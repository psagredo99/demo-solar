import { LightningElement, wire } from 'lwc';
import { refreshApex } from '@salesforce/apex';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import getPipelineRules from '@salesforce/apex/AyenticAdminController.getPipelineRules';
import getGitHubStatus from '@salesforce/apex/AyenticAdminController.getGitHubStatus';
import testGitHubConnection from '@salesforce/apex/AyenticAdminController.testGitHubConnection';
import getTicketCounts from '@salesforce/apex/AyenticAdminController.getTicketCounts';
import getRecentTickets from '@salesforce/apex/AyenticAdminController.getRecentTickets';
import LOGOS from '@salesforce/resourceUrl/IntegracionLogos';
import { ESTADOS, RESPUESTA_PROPUESTA, FASE_DESARROLLO, RESUELTO, mensajeError, cargarFuente, caminoTicket, LOGO_AYESA } from 'c/ayenticUi';

// Las reglas viven en GitHub; Salesforce muestra el espejo que escribe el workflow ayentic-config-sync.
const FICHERO = '.github/ayentic.json';

const MODELOS = { 'claude-opus-5-5': 'Claude Opus 5.5', 'claude-sonnet-5-5': 'Claude Sonnet 5.5' };

const UMBRAL_TEXTO = {
    1: 'Todos los bugs y mejoras van a modo asistido.',
    2: 'Solo los cambios triviales (score 1) van al pipeline autónomo.',
    3: 'Score 1-2 al pipeline autónomo; desde 3, modo asistido.',
    4: 'Score 1-3 al pipeline autónomo; 4-5, modo asistido.',
    5: 'Solo la complejidad máxima (score 5) va a modo asistido.'
};

// Reparto por clasificación del triage (Clasificacion__c); vacío = aún en análisis o anterior al campo
const TIPOS = [
    { value: 'Consulta', label: 'Consultas', css: 'c-seg c-seg_consulta' },
    { value: 'Bug', label: 'Incidencias', css: 'c-seg c-seg_bug' },
    { value: 'Mejora', label: 'Mejoras', css: 'c-seg c-seg_mejora' },
    { value: '', label: 'Sin clasificar', css: 'c-seg c-seg_none' }
];

const PESTANAS = [
    { value: 'resumen', label: 'Resumen' },
    { value: 'reglas', label: 'Reglas (solo lectura)' },
    { value: 'integraciones', label: 'Integraciones' }
];

// Gestores con los que Ayentic puede conectarse: solo informativo, sin formularios.
const DISPONIBLES = [
    { name: 'Jira', logo: `${LOGOS}/jira.svg`, desc: 'Crear y sincronizar incidencias con el proyecto de Jira del cliente.' },
    { name: 'ServiceNow', logo: `${LOGOS}/servicenow.svg`, desc: 'Abrir incidencias ITSM y seguir su estado.' },
    { name: 'Slack', logo: `${LOGOS}/slack.svg`, desc: 'Avisos al equipo cuando cambia el estado de un ticket.' },
    { name: 'Azure DevOps', logo: `${LOGOS}/azuredevops.svg`, desc: 'Work items y sprints en Azure Boards.' }
];

export default class AyenticAdminPanel extends LightningElement {
    logoAyesa = LOGO_AYESA;
    logoAlt = 'Ayesa Digital';
    marcaTexto = null;
    logoGitHub = `${LOGOS}/github.svg`;
    logoSalesforce = `${LOGOS}/salesforce.svg`;
    pulso = null; // null | 'testing' | 'ok' | 'error': animación Salesforce → GitHub de "Probar conexión"
    tab = 'resumen';
    focusTab = false;
    reglas;
    prueba;
    counts = {};
    wiredReglas;
    wiredPrueba;
    wiredCounts;
    wiredRecientes;
    recientes = [];
    testing = false;
    disponibles = DISPONIBLES;
    fichero = FICHERO;

    connectedCallback() {
        cargarFuente(this).then((m) => {
            if (m && m.logo) { this.logoAyesa = m.logo; this.logoAlt = m.cliente; } else if (m) { this.marcaTexto = m.cliente; }
        });
    }

    renderedCallback() {
        if (this.focusTab) {
            this.focusTab = false;
            this.template.querySelector('[role="tab"][aria-selected="true"]').focus();
        }
    }

    @wire(getPipelineRules)
    wiredRules(result) {
        this.wiredReglas = result;
        if (result.data) {
            this.reglas = result.data;
        } else if (result.error) {
            this.toast('Error', mensajeError(result.error, 'No se pudieron leer las reglas.'), 'error');
        }
    }

    @wire(getGitHubStatus)
    wiredStatus(result) {
        this.wiredPrueba = result;
        this.prueba = result.data;
    }

    @wire(getTicketCounts)
    wiredCnt(result) {
        this.wiredCounts = result;
        if (result.data) {
            this.counts = result.data;
        }
    }

    @wire(getRecentTickets)
    wiredRecent(result) {
        this.wiredRecientes = result;
        if (result.data) {
            this.recientes = result.data;
        }
    }

    // ---------- Pestañas (patrón ARIA tabs: flechas izquierda y derecha) ----------
    get tabs() {
        return PESTANAS.map((p) => {
            const sel = p.value === this.tab;
            return { ...p, selected: String(sel), tabindex: sel ? '0' : '-1' };
        });
    }

    get tabLabel() {
        return PESTANAS.find((p) => p.value === this.tab).label;
    }

    get isResumen() {
        return this.tab === 'resumen';
    }

    get isReglas() {
        return this.tab === 'reglas';
    }

    get isIntegraciones() {
        return this.tab === 'integraciones';
    }

    handleTab(event) {
        this.tab = event.currentTarget.dataset.value;
    }

    handleTabKey(event) {
        const delta = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
        if (!delta) {
            return;
        }
        event.preventDefault();
        const i = PESTANAS.findIndex((p) => p.value === this.tab);
        this.tab = PESTANAS[(i + delta + PESTANAS.length) % PESTANAS.length].value;
        this.focusTab = true;
    }

    // ---------- Resumen ----------
    get repositorio() {
        return this.reglas ? this.reglas.repositorio : '';
    }

    get label() {
        return this.reglas ? this.reglas.label : '';
    }

    get github() {
        const r = this.prueba || {};
        const e = {
            ok: { label: 'Conectado', badge: 'c-badge c-badge_done' },
            error: { label: 'Error de conexión', badge: 'c-badge c-badge_error' }
        }[r.Last_Test_Status__c] || { label: 'Sin probar', badge: 'c-badge c-badge_new' };
        return { ...e, fecha: r.Last_Test_Date__c ? new Date(r.Last_Test_Date__c).getTime() : null };
    }

    get testLabel() {
        return this.testing ? 'Probando…' : 'Probar conexión';
    }

    // counts: número de tickets por "Clasificacion__c|Status__c"
    suma(filtro) {
        return Object.entries(this.counts).reduce((s, [k, v]) => {
            const [clasif, status] = k.split('|');
            return filtro(clasif, status) ? s + v : s;
        }, 0);
    }

    get kpis() {
        const total = this.suma(() => true);
        const consultas = this.suma((c) => c === 'Consulta');
        const consultasIa = this.suma((c, st) => c === 'Consulta' && st === RESUELTO);
        return [
            { key: 'total', label: 'Tickets', value: total, hint: 'Todos los estados' },
            {
                key: 'ia',
                label: 'Resueltos por la IA',
                value: consultasIa,
                hint: consultas ? `${Math.round((consultasIa / consultas) * 100)} % de las consultas, sin código` : 'Consultas, sin código'
            },
            { key: 'usuario', label: 'Esperan al usuario', value: this.suma((c, st) => st === RESPUESTA_PROPUESTA), hint: 'Con respuesta propuesta' },
            { key: 'desarrollo', label: 'En desarrollo', value: this.suma((c, st) => FASE_DESARROLLO.includes(st)), hint: 'PR, pruebas y validación' },
            { key: 'resueltos', label: 'Resueltos', value: this.suma((c, st) => st === RESUELTO), hint: 'Cerrados' }
        ];
    }

    get estadoRows() {
        const rows = ESTADOS.map((e) => ({ ...e, count: this.suma((c, st) => st === e.value) }));
        const max = Math.max(1, ...rows.map((r) => r.count));
        return rows.map((r) => ({ ...r, barStyle: `width: ${Math.round((r.count / max) * 100)}%` }));
    }

    get tipoRows() {
        const rows = TIPOS.map((t) => ({ ...t, count: this.suma((c) => c === t.value) }));
        const total = Math.max(1, rows.reduce((s, r) => s + r.count, 0));
        return rows
            .filter((r) => r.count > 0)
            .map((r) => ({ ...r, pct: Math.round((r.count / total) * 100), segStyle: `flex-grow: ${r.count}` }));
    }

    get hayRecientes() {
        return this.recientes.length > 0;
    }

    get recientesRows() {
        return this.recientes.map((t) => {
            const c = caminoTicket(t);
            return {
                id: t.Id,
                name: t.Name,
                summary: t.Summary__c,
                url: `/lightning/r/Dev_Request__c/${t.Id}/view`,
                github: t.GitHub_URL__c,
                clasif: c.clasificacion,
                estado: c.estado,
                fecha: new Date(t.CreatedDate).getTime()
            };
        });
    }

    // ---------- Reglas (solo lectura) ----------
    get espejo() {
        return this.reglas ? this.reglas.espejo : null;
    }

    get urlEditar() {
        return this.repositorio ? `https://github.com/${this.repositorio}/blob/main/${FICHERO}` : null;
    }

    get urlCommit() {
        return this.espejo ? `https://github.com/${this.repositorio}/commit/${this.espejo.Commit_SHA__c}` : null;
    }

    get syncFecha() {
        return this.espejo ? new Date(this.espejo.Last_Sync__c).getTime() : null;
    }

    get regla() {
        const e = this.espejo;
        if (!e) {
            return null;
        }
        const umbral = Math.min(5, Math.max(1, Number(e.Scoring_Threshold__c) || 4));
        const pct = ((umbral - 1) / 4) * 100;
        const advisor = MODELOS[e.Advisor_Model__c] || e.Advisor_Model__c;
        return {
            umbral,
            umbralTexto: e.Auto_Escalate__c
                ? UMBRAL_TEXTO[umbral]
                : 'Auto-escalado desactivado: todos los bugs y mejoras van a modo asistido, sea cual sea el score.',
            fillStyle: `width: ${pct}%`,
            thumbStyle: `left: calc(${pct}% - 12px)`,
            marks: [1, 2, 3, 4, 5].map((n) => ({ n, css: n === umbral ? 'c-scale__mark c-scale__mark_on' : 'c-scale__mark' })),
            modeloDesarrollo: MODELOS[e.Default_Model__c] || e.Default_Model__c,
            modeloDesarrolloId: e.Default_Model__c,
            modeloTriage: MODELOS[e.Triage_Model__c] || e.Triage_Model__c,
            modeloTriageId: e.Triage_Model__c,
            autoCss: e.Auto_Escalate__c ? 'c-switch c-switch_on' : 'c-switch',
            autoTexto: e.Auto_Escalate__c ? 'Activado' : 'Desactivado',
            advisorCss: e.Advisor_Enabled__c ? 'c-switch c-switch_on' : 'c-switch',
            advisorTexto: e.Advisor_Enabled__c ? `Activo · ${advisor}` : 'Desactivado',
            advisorAyuda: e.Advisor_Enabled__c
                ? `Sonnet 5.5 consulta a ${advisor} antes de fijar gravedad, complejidad y modo.`
                : 'Sonnet 5.5 decide solo la gravedad, la complejidad y el modo.'
        };
    }

    // ---------- Acciones ----------
    handleRefresh() {
        refreshApex(this.wiredReglas);
        refreshApex(this.wiredPrueba);
        refreshApex(this.wiredCounts);
        refreshApex(this.wiredRecientes);
    }

    get pulsoCss() {
        return `c-pulse c-pulse_${this.pulso}`;
    }

    get pulsoTexto() {
        return { testing: 'Probando la conexión de Salesforce con GitHub', ok: 'Conexión correcta', error: 'Fallo de conexión' }[this.pulso];
    }

    async handleTest() {
        this.testing = true;
        this.pulso = 'testing';
        let ok = false;
        try {
            // Mínimo 1,8 s para que se vea el viaje de la bola aunque GitHub responda antes
            // eslint-disable-next-line @lwc/lwc/no-async-operation
            const [r] = await Promise.all([testGitHubConnection(), new Promise((res) => setTimeout(res, 1800))]);
            ok = r.ok;
            this.toast(r.ok ? 'GitHub conectado' : 'Fallo de conexión', r.mensaje, r.ok ? 'success' : 'error');
            await refreshApex(this.wiredPrueba);
        } catch (e) {
            this.toast('Error', mensajeError(e, 'No se pudo probar la conexión.'), 'error');
        } finally {
            this.testing = false;
            this.pulso = ok ? 'ok' : 'error';
        }
    }

    toast(title, message, variant) {
        this.dispatchEvent(new ShowToastEvent({ title, message, variant }));
    }
}
