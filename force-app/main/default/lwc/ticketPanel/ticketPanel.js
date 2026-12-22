import { LightningElement, track, wire } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { refreshApex } from '@salesforce/apex';
import createTicket from '@salesforce/apex/TicketController.createTicket';
import openIssue from '@salesforce/apex/TicketController.openIssue';
import getSampleTicket from '@salesforce/apex/TicketController.getSampleTicket';
import getMyTickets from '@salesforce/apex/TicketController.getMyTickets';
import closeTicket from '@salesforce/apex/TicketController.closeTicket';
import { RESPUESTA_PROPUESTA, FASE_DESARROLLO, RESUELTO, caminoTicket, tipoTicket, mensajeError, cargarFuente, LOGO_AYESA } from 'c/ayenticUi';

const MAX_FILE_BYTES = 3 * 1024 * 1024;
const INITIAL_LIMIT = 10;
const REFRESH_MS = 15000;
// Recibido / En revisión / Validando (UAT): quien abrió el ticket puede cerrarlo con su resolución.
const CERRABLES = ['New', 'In Progress', 'Promoted (UAT)'];

const TIPOS = [
    { value: 'Incidencia', title: 'Incidencia', desc: 'Algo no funciona como debería.' },
    { value: 'Mejora', title: 'Propuesta de mejora', desc: 'Una funcionalidad nueva o un cambio.' }
];

// Filtros de estado (Tabs). null = todos.
const FILTROS = [
    { value: 'todos', label: 'Todos', estados: null },
    { value: 'usuario', label: 'Esperan al usuario', estados: [RESPUESTA_PROPUESTA] },
    { value: 'desarrollo', label: 'En desarrollo', estados: FASE_DESARROLLO },
    { value: 'resueltos', label: 'Resueltos', estados: [RESUELTO] }
];

const TIPOS_FILTRO = [
    { label: 'Todos los tipos', value: '' },
    { label: 'Incidencias', value: 'Incidencia' },
    { label: 'Mejoras', value: 'Mejora' }
];

const RESOLUCIONES = ['Ajuste de datos', 'Sin acción requerida', 'Requiere desarrollo'];

const OBJETOS = [
    { label: 'Simulación Solar', value: 'Simulacion_Solar__c' },
    { label: 'Oportunidad', value: 'Opportunity' },
    { label: 'Cuenta', value: 'Account' },
    { label: 'Contacto', value: 'Contact' }
];

export default class TicketPanel extends LightningElement {
    logoAyesa = LOGO_AYESA;
    logoAlt = 'Ayesa Digital';
    marcaTexto = null;
    // Formulario
    title = '';
    titleError = false;
    description = '';
    ticketType = 'Incidencia';
    affectedObject = 'Simulacion_Solar__c';
    pendingRecordId = null;
    pendingLabel = '';
    @track affectedRecords = [];
    @track steps = [{ key: 1, value: '' }];
    stepSeq = 1;
    expectedResult = '';
    acceptanceCriteria = '';
    autofilling = false;
    syncTextareas = false;
    fileName = '';
    fileBase64 = '';
    isSubmitting = false;
    focusTitle = false;

    // Mis tickets y detalle (selectedId null = formulario de nuevo ticket)
    wiredTickets;
    @track rows = [];
    selectedId = null;
    filterTab = 'todos';
    filterType = '';
    searchText = '';
    showAll = false;
    closing = false;
    closingBusy = false;
    resolutionType = RESOLUCIONES[0];
    resolutionNote = '';

    connectedCallback() {
        cargarFuente(this).then((m) => {
            if (m && m.logo) { this.logoAyesa = m.logo; this.logoAlt = m.cliente; } else if (m) { this.marcaTexto = m.cliente; }
        });
        // Los workflows de GitHub cambian el estado del ticket: refresco periódico de la lista.
        // ponytail: sondeo cada 15 s; un Platform Event + empApi si hiciera falta tiempo real.
        // eslint-disable-next-line @lwc/lwc/no-async-operation
        this.refreshTimer = setInterval(() => refreshApex(this.wiredTickets), REFRESH_MS);
    }

    disconnectedCallback() {
        clearInterval(this.refreshTimer);
    }

    renderedCallback() {
        // Tras Autorrellenar, los textarea no siempre repintan su value enlazado: se fija en el DOM
        if (this.syncTextareas) {
            this.syncTextareas = false;
            this.template.querySelectorAll('textarea[name]').forEach((t) => {
                t.value = this[t.name] || '';
            });
        }
        if (this.focusTitle) {
            this.focusTitle = false;
            const titulo = this.template.querySelector('[data-id="title"]');
            if (titulo) {
                titulo.focus();
            }
        }
    }

    // ---------- Formulario ----------
    get typeChoices() {
        return TIPOS.map((t) => ({ ...t, pressed: String(t.value === this.ticketType) }));
    }

    get isIncident() {
        return this.ticketType === 'Incidencia';
    }

    get descriptionLabel() {
        return this.isIncident ? 'Descripción del problema' : 'Descripción y objetivo';
    }

    get titleInvalid() {
        return String(this.titleError);
    }

    get createLabel() {
        return this.isSubmitting ? 'Creando ticket…' : 'Crear ticket';
    }

    get objectOptions() {
        return OBJETOS.map((o) => ({ ...o, selected: o.value === this.affectedObject }));
    }

    get canAddAffected() {
        return !this.pendingRecordId;
    }

    get hasAffected() {
        return this.affectedRecords.length > 0;
    }

    get stepRows() {
        return this.steps.map((s, i) => ({
            key: s.key,
            value: s.value,
            number: i + 1,
            label: `Paso ${i + 1}`,
            removeLabel: `Quitar paso ${i + 1}`
        }));
    }

    get stepsAsText() {
        return this.steps
            .map((s) => (s.value || '').trim())
            .filter((v) => v)
            .map((v, i) => `${i + 1}. ${v}`)
            .join('\n');
    }

    handleNew() {
        this.selectedId = null;
        this.focusTitle = true;
    }

    handleTypeSelect(event) {
        this.ticketType = event.currentTarget.dataset.value;
    }

    handleChange(event) {
        this[event.target.name] = event.target.value;
        if (event.target.name === 'title' && this.title.trim()) {
            this.titleError = false;
        }
    }

    handleStepChange(event) {
        const key = Number(event.target.dataset.key);
        const val = event.target.value;
        this.steps = this.steps.map((s) => (s.key === key ? { ...s, value: val } : s));
    }

    addStep() {
        this.stepSeq += 1;
        this.steps = [...this.steps, { key: this.stepSeq, value: '' }];
    }

    removeStep(event) {
        const key = Number(event.currentTarget.dataset.key);
        const remaining = this.steps.filter((s) => s.key !== key);
        this.steps = remaining.length ? remaining : [{ key: ++this.stepSeq, value: '' }];
    }

    handleObjectChange(event) {
        this.affectedObject = event.target.value;
        this.clearPicker();
    }

    handleRecordSelect(event) {
        this.pendingRecordId = event.detail.recordId || null;
        this.pendingLabel = this.pendingRecordId;
        if (this.pendingRecordId) {
            try {
                const rec = event.target.getSelectedRecord && event.target.getSelectedRecord();
                this.pendingLabel = (rec && (rec.label || rec.title || rec.name)) || this.pendingRecordId;
            } catch {
                this.pendingLabel = this.pendingRecordId;
            }
        }
    }

    handleAddAffected() {
        if (!this.pendingRecordId) {
            return;
        }
        if (this.affectedRecords.some((r) => r.recordId === this.pendingRecordId)) {
            this.toast('Ya añadido', 'Ese registro ya está en la lista.', 'warning');
            this.clearPicker();
            return;
        }
        const opt = OBJETOS.find((o) => o.value === this.affectedObject) || {};
        const objLabel = opt.label || this.affectedObject;
        const display = `${objLabel}: ${this.pendingLabel}`;
        this.affectedRecords = [
            ...this.affectedRecords,
            {
                key: `${this.affectedObject}:${this.pendingRecordId}`,
                objectApiName: this.affectedObject,
                objectLabel: objLabel,
                recordId: this.pendingRecordId,
                label: this.pendingLabel,
                display,
                removeLabel: `Quitar ${display}`
            }
        ];
        this.clearPicker();
    }

    handleRemoveAffected(event) {
        const key = event.currentTarget.dataset.key;
        this.affectedRecords = this.affectedRecords.filter((r) => r.key !== key);
    }

    clearPicker() {
        this.pendingRecordId = null;
        this.pendingLabel = '';
        const picker = this.template.querySelector('lightning-record-picker');
        if (picker && picker.clearSelection) {
            picker.clearSelection();
        }
    }

    handleFile(event) {
        const file = event.target.files && event.target.files[0];
        if (!file) {
            return;
        }
        if (file.size > MAX_FILE_BYTES) {
            this.toast('Archivo demasiado grande', 'El máximo es 3 MB.', 'warning');
            event.target.value = '';
            return;
        }
        this.fileName = file.name;
        const reader = new FileReader();
        reader.onload = () => {
            this.fileBase64 = reader.result.split(',')[1];
        };
        reader.readAsDataURL(file);
    }

    removeFile() {
        this.fileName = '';
        this.fileBase64 = '';
        const input = this.template.querySelector('input[type="file"]');
        if (input) {
            input.value = '';
        }
    }

    async handleCreate() {
        if (!this.title.trim()) {
            this.titleError = true;
            this.template.querySelector('[data-id="title"]').focus();
            return;
        }
        this.isSubmitting = true;
        try {
            const inc = this.isIncident;
            const input = {
                title: this.title,
                description: this.description,
                ticketType: this.ticketType,
                affectedRecords: inc
                    ? this.affectedRecords.map(({ objectApiName, objectLabel, recordId, label }) => ({
                          objectApiName,
                          objectLabel,
                          recordId,
                          label
                      }))
                    : null,
                stepsToReproduce: inc ? this.stepsAsText : null,
                expectedResult: inc ? this.expectedResult : null,
                acceptanceCriteria: inc ? null : this.acceptanceCriteria,
                fileName: inc ? this.fileName : null,
                fileBase64: inc ? this.fileBase64 : null
            };
            const rec = await createTicket({ input });
            const conIssue = await openIssue({ ticketId: rec.Id });
            if (conIssue.GitHub_Issue_Number__c) {
                this.toast('Ticket creado', `${rec.Name}: issue #${conIssue.GitHub_Issue_Number__c} abierto en GitHub. La IA lo está analizando.`, 'success');
            } else {
                this.toast('Ticket creado', `${rec.Name} guardado. GitHub no ha respondido; el issue se abrirá en segundo plano.`, 'warning');
            }
            this.resetForm();
            await refreshApex(this.wiredTickets);
            this.select(rec.Id);
        } catch (e) {
            this.toast('Error', mensajeError(e, 'No se pudo crear el ticket.'), 'error');
        } finally {
            this.isSubmitting = false;
        }
    }

    // Autorrellenar (demos): un caso de ejemplo con registros reales de la org para el tipo elegido
    handleAutofill() {
        this.autofilling = true;
        getSampleTicket({ ticketType: this.ticketType })
            .then((t) => {
                if (!t) {
                    this.toast('Sin datos', 'No hay simulaciones solares con las que preparar un ejemplo.', 'warning');
                    return;
                }
                this.resetForm();
                this.title = t.title;
                this.titleError = false;
                this.description = t.description || '';
                this.expectedResult = t.expectedResult || '';
                this.acceptanceCriteria = t.acceptanceCriteria || '';
                const pasos = (t.stepsToReproduce || '').split('\n').filter((p) => p.trim());
                if (pasos.length) this.steps = pasos.map((value) => ({ key: ++this.stepSeq, value }));
                this.affectedRecords = (t.affectedRecords || []).map((r) => {
                    const display = `${r.objectLabel}: ${r.label}`;
                    return { ...r, key: `${r.objectApiName}:${r.recordId}`, display, removeLabel: `Quitar ${display}` };
                });
                this.syncTextareas = true;
            })
            .catch((e) => this.toast('Error', mensajeError(e, 'No se pudo preparar el ejemplo.'), 'error'))
            .finally(() => {
                this.autofilling = false;
            });
    }

    resetForm() {
        this.title = '';
        this.titleError = false;
        this.description = '';
        this.affectedRecords = [];
        this.clearPicker();
        this.stepSeq += 1;
        this.steps = [{ key: this.stepSeq, value: '' }];
        this.expectedResult = '';
        this.acceptanceCriteria = '';
        this.removeFile();
    }

    // ---------- Mis tickets ----------
    @wire(getMyTickets)
    wired(result) {
        this.wiredTickets = result;
        if (result.data) {
            this.rows = result.data;
        }
    }

    get filterTabs() {
        return FILTROS.map((f) => ({ ...f, pressed: String(f.value === this.filterTab) }));
    }

    get filterTypeOptions() {
        return TIPOS_FILTRO.map((o) => ({ ...o, selected: o.value === this.filterType }));
    }

    get filteredRows() {
        const estados = FILTROS.find((f) => f.value === this.filterTab).estados;
        const q = this.searchText.trim().toLowerCase();
        return (this.rows || []).filter(
            (t) =>
                (!estados || estados.includes(t.Status__c)) &&
                (!this.filterType || t.Type__c === this.filterType) &&
                (!q || (t.Summary__c || '').toLowerCase().includes(q) || (t.Name || '').toLowerCase().includes(q))
        );
    }

    get hasTickets() {
        return this.filteredRows.length > 0;
    }

    get ticketCount() {
        return this.filteredRows.length;
    }

    get hasFilters() {
        return !!(this.filterTab !== 'todos' || this.filterType || this.searchText);
    }

    get emptyTitle() {
        return this.hasFilters ? 'Ningún ticket coincide con los filtros' : 'Aún no tienes tickets';
    }

    get emptyText() {
        return this.hasFilters
            ? 'Prueba con otro estado, tipo o texto de búsqueda.'
            : 'Crea el primero con el formulario: la IA lo analizará en unos minutos.';
    }

    get hasMore() {
        return !this.showAll && this.filteredRows.length > INITIAL_LIMIT;
    }

    get showMoreLabel() {
        return `Ver todos (${this.filteredRows.length})`;
    }

    decorar(t) {
        const camino = caminoTicket(t);
        const tipo = tipoTicket(t.Type__c);
        const issue = t.GitHub_URL__c ? `Issue #${t.GitHub_Issue_Number__c}` : '';
        return {
            ...t,
            tipo,
            issue,
            hasIssue: !!issue,
            camino,
            meta: issue ? `${camino.clasificacion.label} · ${issue}` : camino.clasificacion.label,
            eyebrow: issue ? `${t.Name} · ${issue}` : t.Name,
            statusLabel: camino.estado.label,
            badge: camino.estado.badge,
            created: t.CreatedDate ? new Date(t.CreatedDate).getTime() : null,
            recordUrl: `/lightning/r/Dev_Request__c/${t.Id}/view`,
            canClose: CERRABLES.includes(t.Status__c)
        };
    }

    get tickets() {
        const rows = this.showAll ? this.filteredRows : this.filteredRows.slice(0, INITIAL_LIMIT);
        return rows.map((t) => {
            const sel = t.Id === this.selectedId;
            return {
                ...this.decorar(t),
                current: sel ? 'true' : null,
                rowCss: sel ? 'c-row c-row_selected' : 'c-row'
            };
        });
    }

    // Detalle del ticket seleccionado (aunque los filtros lo oculten de la tabla)
    get selected() {
        const t = (this.rows || []).find((r) => r.Id === this.selectedId);
        return t ? this.decorar(t) : null;
    }

    // Lista de un elemento con key = Id: c-ticket-resolution se crea de nuevo al cambiar de ticket
    get selectedKeyed() {
        return this.selected ? [this.selected] : [];
    }

    get detailLabel() {
        return this.selected ? `Detalle de ${this.selected.Name}` : 'Nuevo ticket';
    }

    get resolutionOptions() {
        return RESOLUCIONES.map((r) => ({ value: r, label: r, selected: r === this.resolutionType }));
    }

    select(id) {
        if (id !== this.selectedId) {
            this.selectedId = id;
            this.closing = false;
        }
    }

    handleSelect(event) {
        this.select(event.currentTarget.dataset.id);
    }

    handleFilterTab(event) {
        this.filterTab = event.currentTarget.dataset.value;
        this.showAll = false;
    }

    handleFilterType(event) {
        this.filterType = event.target.value;
        this.showAll = false;
    }

    handleSearch(event) {
        this.searchText = event.target.value;
        this.showAll = false;
    }

    handleClearFilters() {
        this.filterTab = 'todos';
        this.filterType = '';
        this.searchText = '';
    }

    handleShowAll() {
        this.showAll = true;
    }

    handleRefresh() {
        refreshApex(this.wiredTickets);
    }

    // Aceptar / rechazar la respuesta propuesta lo hace c-ticket-resolution; aquí solo se refresca la lista.
    handleTicketChange() {
        refreshApex(this.wiredTickets);
    }

    openClose() {
        this.closing = true;
        this.resolutionType = RESOLUCIONES[0];
        this.resolutionNote = '';
    }

    cancelClose() {
        this.closing = false;
    }

    handleResolutionTypeChange(event) {
        this.resolutionType = event.target.value;
    }

    handleResolutionNoteChange(event) {
        this.resolutionNote = event.target.value;
    }

    async confirmClose() {
        this.closingBusy = true;
        try {
            await closeTicket({
                ticketId: this.selectedId,
                resolutionType: this.resolutionType,
                resolutionNote: this.resolutionNote
            });
            this.toast('Ticket cerrado', 'Resolución registrada e issue cerrado en GitHub.', 'success');
            this.closing = false;
            await refreshApex(this.wiredTickets);
        } catch (e) {
            this.toast('Error', mensajeError(e, 'No se pudo cerrar el ticket.'), 'error');
        } finally {
            this.closingBusy = false;
        }
    }

    toast(title, message, variant) {
        this.dispatchEvent(new ShowToastEvent({ title, message, variant }));
    }
}
