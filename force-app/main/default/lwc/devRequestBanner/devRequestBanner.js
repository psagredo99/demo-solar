import { LightningElement, api, wire } from 'lwc';
import { getRecord, getFieldValue, notifyRecordUpdateAvailable } from 'lightning/uiRecordApi';
import NAME from '@salesforce/schema/Dev_Request__c.Name';
import SUMMARY from '@salesforce/schema/Dev_Request__c.Summary__c';
import STATUS from '@salesforce/schema/Dev_Request__c.Status__c';
import TYPE from '@salesforce/schema/Dev_Request__c.Type__c';
import RESOLUTION_TYPE from '@salesforce/schema/Dev_Request__c.Resolution_Type__c';
import ISSUE_NUMBER from '@salesforce/schema/Dev_Request__c.GitHub_Issue_Number__c';
import ISSUE_URL from '@salesforce/schema/Dev_Request__c.GitHub_URL__c';
import CLASIFICACION from '@salesforce/schema/Dev_Request__c.Clasificacion__c';
import { caminoTicket, tipoTicket, cargarFuente } from 'c/ayenticUi';

const FIELDS = [NAME, SUMMARY, STATUS, TYPE, RESOLUTION_TYPE, ISSUE_NUMBER, ISSUE_URL];
// Opcional: sin permiso sobre el campo, el camino se deduce del estado
const OPTIONAL_FIELDS = [CLASIFICACION];
const REFRESH_MS = 15000;

/** Cabecera de la ficha del ticket: tipo, estado, camino y enlace al issue. */
export default class DevRequestBanner extends LightningElement {
    @api recordId;
    record;
    timer;

    @wire(getRecord, { recordId: '$recordId', fields: FIELDS, optionalFields: OPTIONAL_FIELDS })
    wired({ data }) {
        if (data) {
            this.record = data;
        }
    }

    // Los workflows de GitHub cambian el estado: refresco periódico de la ficha (también ticketResolution).
    // ponytail: sondeo cada 15 s, como ticketPanel; Platform Event + empApi si hiciera falta tiempo real.
    connectedCallback() {
        cargarFuente(this);
        // eslint-disable-next-line @lwc/lwc/no-async-operation
        this.timer = setInterval(() => notifyRecordUpdateAvailable([{ recordId: this.recordId }]), REFRESH_MS);
    }

    disconnectedCallback() {
        clearInterval(this.timer);
    }

    valor(field) {
        return getFieldValue(this.record, field);
    }

    get name() {
        return this.valor(NAME);
    }

    get summary() {
        return this.valor(SUMMARY);
    }

    get camino() {
        return caminoTicket({
            Status__c: this.valor(STATUS),
            Clasificacion__c: this.valor(CLASIFICACION),
            Resolution_Type__c: this.valor(RESOLUTION_TYPE)
        });
    }

    get tipo() {
        return tipoTicket(this.valor(TYPE));
    }

    get issueUrl() {
        return this.valor(ISSUE_URL);
    }

    get issueNumber() {
        return this.valor(ISSUE_NUMBER);
    }

    get caminoLabel() {
        return `Camino del ticket: ${this.camino.titulo.toLowerCase()}`;
    }
}
