import { LightningElement, api, wire } from 'lwc';
import { getRecord, getFieldValue, notifyRecordUpdateAvailable } from 'lightning/uiRecordApi';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import acceptProposedAnswer from '@salesforce/apex/TicketController.acceptProposedAnswer';
import rejectProposedAnswer from '@salesforce/apex/TicketController.rejectProposedAnswer';
import STATUS from '@salesforce/schema/Dev_Request__c.Status__c';
import RESOLUTION from '@salesforce/schema/Dev_Request__c.Resolution__c';
import CLASIFICACION from '@salesforce/schema/Dev_Request__c.Clasificacion__c';
import RESOLUTION_TYPE from '@salesforce/schema/Dev_Request__c.Resolution_Type__c';
import { RESPUESTA_PROPUESTA, RESUELTO, mensajeError, cargarFuente } from 'c/ayenticUi';

/**
 * Respuesta propuesta (aceptar / rechazar con motivo), resolución o "en curso".
 * Se usa en la ficha del ticket (tarjeta) y en el detalle de "Mis tickets" (ticketPanel, embedded): una sola lógica.
 */
export default class TicketResolution extends LightningElement {
    @api recordId;
    @api embedded = false;
    record;
    rejecting = false;
    reason = '';
    reasonError = false;
    busy = false;
    focusReason = false;

    @wire(getRecord, { recordId: '$recordId', fields: [STATUS, RESOLUTION, RESOLUTION_TYPE], optionalFields: [CLASIFICACION] })
    wired({ data }) {
        if (data) {
            this.record = data;
        }
    }

    connectedCallback() {
        cargarFuente(this);
    }

    renderedCallback() {
        if (this.focusReason) {
            this.focusReason = false;
            const motivo = this.template.querySelector('textarea');
            if (motivo) {
                motivo.focus();
            }
        }
    }

    get status() {
        return this.record ? getFieldValue(this.record, STATUS) : null;
    }

    get answer() {
        return this.record ? getFieldValue(this.record, RESOLUTION) : null;
    }

    // Formato mínimo que pide el triage: 1.ª línea = conclusión, «- » = viñeta, línea acabada en «:» = subtítulo.
    // Un texto sin ese formato sale como párrafos.
    get answerBlocks() {
        const bloques = [];
        (this.answer || '')
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean)
            .forEach((l, i) => {
                if (l.startsWith('- ')) {
                    let lista = bloques[bloques.length - 1];
                    if (!lista || !lista.items) {
                        lista = { key: `b${i}`, css: 'c-answer__list', items: [] };
                        bloques.push(lista);
                    }
                    lista.items.push({ key: `i${i}`, text: l.slice(2) });
                } else {
                    let css = 'c-answer__text';
                    let text = l;
                    if (i === 0) {
                        css = 'c-answer__lead';
                    } else if (l.endsWith(':')) {
                        css = 'c-answer__heading';
                        text = l.slice(0, -1);
                    }
                    bloques.push({ key: `b${i}`, css, text });
                }
            });
        return bloques;
    }

    get resolutionType() {
        return (this.record && getFieldValue(this.record, RESOLUTION_TYPE)) || 'Resuelto';
    }

    get isAnswerProposed() {
        return this.status === RESPUESTA_PROPUESTA;
    }

    get isResolved() {
        return this.status === RESUELTO;
    }

    // Qué falta en cada fase, en lenguaje del usuario (el detalle técnico está en el issue)
    get pendiente() {
        const desarrollo = {
            titulo: 'En desarrollo',
            texto: 'Estamos trabajando en la solución. Te avisaremos aquí cuando esté lista para probar.'
        };
        const fases = {
            'PR Open': desarrollo,
            'Deployed (DEV)': {
                titulo: 'En pruebas',
                texto: 'La solución ya está en el entorno de pruebas. El siguiente paso es validarla.'
            },
            'Promoted (UAT)': {
                titulo: 'En validación',
                texto: 'La solución está en validación. El ticket se cerrará cuando se confirme que funciona.'
            }
        };
        const clasif = this.record ? getFieldValue(this.record, CLASIFICACION) : null;
        if (clasif === 'Bug' || clasif === 'Mejora') {
            fases['In Progress'] = desarrollo;
        }
        return (
            fases[this.status] || {
                titulo: 'En análisis',
                texto: 'Estamos analizando tu ticket. En unos minutos verás aquí la respuesta o el siguiente paso.'
            }
        );
    }

    get isPending() {
        return !!this.record;
    }

    get panelClass() {
        return this.embedded ? 'c-stack' : 'c-card c-card_padded';
    }

    get reasonInvalid() {
        return String(this.reasonError);
    }

    startReject() {
        this.rejecting = true;
        this.focusReason = true;
    }

    cancelReject() {
        this.rejecting = false;
        this.reason = '';
        this.reasonError = false;
    }

    handleReason(event) {
        this.reason = event.target.value;
        if (this.reason.trim()) {
            this.reasonError = false;
        }
    }

    handleAccept() {
        this.run(
            () => acceptProposedAnswer({ ticketId: this.recordId }),
            'Respuesta aceptada',
            'Ticket resuelto e issue cerrado en GitHub.',
            'success'
        );
    }

    handleReject() {
        if (!this.reason.trim()) {
            this.reasonError = true;
            this.template.querySelector('textarea').focus();
            return;
        }
        this.run(
            () => rejectProposedAnswer({ ticketId: this.recordId, reason: this.reason.trim() }),
            'Respuesta rechazada',
            'El ticket vuelve a revisión y la IA lo reanaliza con tu motivo.',
            'info'
        );
    }

    async run(llamada, title, message, variant) {
        this.busy = true;
        try {
            await llamada();
            this.cancelReject();
            this.dispatchEvent(new ShowToastEvent({ title, message, variant }));
            notifyRecordUpdateAvailable([{ recordId: this.recordId }]);
            this.dispatchEvent(new CustomEvent('ticketchange'));
        } catch (e) {
            this.dispatchEvent(
                new ShowToastEvent({
                    title: 'Error',
                    message: mensajeError(e, 'No se pudo completar la acción.'),
                    variant: 'error'
                })
            );
        } finally {
            this.busy = false;
        }
    }
}
