// Estados de Dev_Request__c compartidos por ticketPanel, devRequestBanner, ticketResolution y ayenticAdminPanel.
// Mismos valores API que TicketEstado (Apex). Las clases c-badge_* están en c/ayenticStyles.
import { loadStyle } from 'lightning/platformResourceLoader';
import MONTSERRAT from '@salesforce/resourceUrl/Montserrat';
import AYESA_LOGO from '@salesforce/resourceUrl/AyesaLogo';

// Logos oficiales de Ayesa Digital (recurso estático AyesaLogo): logotipo horizontal y símbolo de la flor
export const LOGO_AYESA = `${AYESA_LOGO}/ayesa-digital.png`;
export const LOGO_FLOR = `${AYESA_LOGO}/ayesa-flor.png`;

export const RESPUESTA_PROPUESTA = 'Answer Proposed';
export const EN_DESARROLLO = 'PR Open';
export const RESUELTO = 'Done';

export const ESTADOS = [
    { value: 'New', label: 'Recibido', badge: 'c-badge c-badge_new' },
    { value: 'In Progress', label: 'En revisión', badge: 'c-badge c-badge_review' },
    { value: RESPUESTA_PROPUESTA, label: 'Respuesta propuesta', badge: 'c-badge c-badge_answer' },
    { value: EN_DESARROLLO, label: 'En desarrollo', badge: 'c-badge c-badge_dev' },
    { value: 'Deployed (DEV)', label: 'En pruebas', badge: 'c-badge c-badge_test' },
    { value: 'Promoted (UAT)', label: 'Validando', badge: 'c-badge c-badge_test' },
    { value: RESUELTO, label: 'Resuelto', badge: 'c-badge c-badge_done' }
];

// "En desarrollo" en filtros y KPIs: PR abierta, pruebas en DEV y validación en UAT
export const FASE_DESARROLLO = [EN_DESARROLLO, 'Deployed (DEV)', 'Promoted (UAT)'];

export function estado(value) {
    return ESTADOS.find((e) => e.value === value) || { value, label: value || '', badge: 'c-badge c-badge_new' };
}

// Camino de estados según la clasificación del triage (Clasificacion__c). Consulta y desarrollo no comparten
// pasos: cada uno tiene los suyos y su propia etiqueta para el mismo valor de Status__c.
const CAMINOS = {
    triage: {
        titulo: 'En análisis',
        texto: 'La IA consulta la memoria del proyecto, los registros, el código y los permisos para decidir si es una consulta o si requiere desarrollo.',
        pasos: [
            { estados: ['New'], label: 'Recibido' },
            { estados: ['In Progress'], label: 'En análisis IA' },
            { estados: [], label: 'Consulta o desarrollo' }
        ]
    },
    consulta: {
        titulo: 'Consulta',
        texto: 'La IA propone una respuesta sin cambios de código. Se cierra cuando la aceptas; si no te sirve, pasa a desarrollo.',
        pasos: [
            { estados: ['New', 'In Progress'], label: 'Consulta identificada' },
            { estados: [RESPUESTA_PROPUESTA], label: 'Respuesta propuesta' },
            { estados: [RESUELTO], label: 'Respuesta aceptada' }
        ]
    },
    desarrollo: {
        titulo: 'Desarrollo',
        texto: 'Requiere cambios: agentes hasta una PR validada con capturas, merge de una persona, pruebas en DEV y validación en UAT.',
        pasos: [
            { estados: [], label: 'Confirmada' },
            { estados: ['New', 'In Progress', EN_DESARROLLO], label: 'En desarrollo' },
            { estados: ['Deployed (DEV)'], label: 'En pruebas (DEV)' },
            { estados: ['Promoted (UAT)'], label: 'Validando (UAT)' },
            { estados: [RESUELTO], label: 'Resuelta' }
        ]
    }
};

const CLASIFICACION = {
    Consulta: { label: 'Consulta', badge: 'c-badge c-badge_outline' },
    Bug: { label: 'Incidencia', badge: 'c-badge c-badge_outline' },
    Mejora: { label: 'Mejora', badge: 'c-badge c-badge_outline' }
};

// Sin clasificación (tickets anteriores al campo o recién rechazados) se deduce del estado
function tipoCamino(status, clasif, resolutionType) {
    if (clasif === 'Consulta') return 'consulta';
    if (clasif === 'Bug' || clasif === 'Mejora') return 'desarrollo';
    if (status === RESPUESTA_PROPUESTA || (status === RESUELTO && resolutionType !== 'Requiere desarrollo')) return 'consulta';
    if (FASE_DESARROLLO.includes(status) || status === RESUELTO) return 'desarrollo';
    return 'triage';
}

/**
 * Camino del ticket: tipo, clasificación visible, pasos con su estado y etiqueta del estado actual.
 * @param {object} t campos Status__c, Clasificacion__c y Resolution_Type__c
 */
export function caminoTicket(t) {
    const tipo = tipoCamino(t.Status__c, t.Clasificacion__c, t.Resolution_Type__c);
    const camino = CAMINOS[tipo];
    const clasif =
        CLASIFICACION[t.Clasificacion__c] ||
        (tipo === 'consulta' ? CLASIFICACION.Consulta : tipo === 'desarrollo' ? CLASIFICACION.Bug : { label: 'Sin clasificar', badge: 'c-badge c-badge_new' });
    const actual = camino.pasos.findIndex((p) => p.estados.includes(t.Status__c));
    const pasos = camino.pasos.map((p, i) => {
        const hecho = i < actual || (i === actual && t.Status__c === RESUELTO);
        let css = hecho ? 'c-step c-step_done' : 'c-step';
        if (i === actual) css += ' c-step_current';
        const label = tipo === 'desarrollo' && i === 0 ? `${clasif.label} confirmada` : p.label;
        return { key: `${tipo}-${i}`, label, css, current: i === actual ? 'step' : null, sr: hecho ? '(completado)' : '' };
    });
    return {
        tipo,
        titulo: camino.titulo,
        texto: camino.texto,
        clasificacion: clasif,
        pasos,
        estado: { label: actual >= 0 ? pasos[actual].label : estado(t.Status__c).label, badge: estado(t.Status__c).badge }
    };
}

export function tipoTicket(value) {
    return value === 'Mejora' ? { label: 'Mejora', largo: 'Propuesta de mejora' } : { label: 'Incidencia', largo: 'Incidencia' };
}

export function mensajeError(e, porDefecto) {
    return (e && e.body && e.body.message) || porDefecto;
}

// Fuente Montserrat del tema daisyUI Ayesa (recurso estático Montserrat, OFL). loadStyle no carga dos veces la
// misma URL; si falla, queda la pila de respaldo de c/ayenticStyles (system-ui).
// También aplica la marca del cliente activo en Demo Studio (colores del tema) y devuelve esa marca (null = Ayesa),
// para que quien muestre logo lo cambie: cargarFuente(this).then((m) => ...).
export function cargarFuente(cmp) {
    loadStyle(cmp, `${MONTSERRAT}/montserrat.css`).catch(() => {});
    return marcaActiva().then((m) => {
        aplicarColores(cmp.template.host, m);
        return m;
    });
}

// Sin caché: Lightning es una SPA y una marca guardada en el módulo sobreviviría a un cambio de cliente en Demo Studio
export function marcaActiva() {
    // En este proyecto no hay marca de cliente (Demo Studio): siempre Ayesa
    return Promise.resolve(null);
}

const hexRgb = (hex) => {
    const c = /^#([0-9a-f]{6})$/i.exec(hex || '');
    return c ? [0, 2, 4].map((i) => parseInt(c[1].substr(i, 2), 16)) : null;
};
// Mezcla con blanco (f > 0) o con negro (f < 0)
const mezcla = (rgb, f) => '#' + rgb.map((v) => Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f)).toString(16).padStart(2, '0')).join('');
const textoSobre = (rgb) => {
    const [r, g, b] = rgb.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#181818' : '#ffffff';
};

function aplicarColores(host, m) {
    const p = hexRgb(m && m.colorPrimario);
    if (!host || !p) return;
    const s = hexRgb(m.colorSecundario) || p;
    const vars = {
        '--color-primary': m.colorPrimario,
        '--color-primary-content': textoSobre(p),
        '--ay-primary-hover': mezcla(p, -0.3),
        '--ay-primary-soft': mezcla(p, 0.9),
        '--ay-muted-soft': mezcla(p, 0.96),
        '--ay-ring': `0 0 0 3px rgba(${p.join(',')}, 0.18)`,
        '--color-secondary': mezcla(s, 0),
        '--color-secondary-content': textoSobre(s)
    };
    Object.entries(vars).forEach(([k, v]) => host.style.setProperty(k, v));
}
