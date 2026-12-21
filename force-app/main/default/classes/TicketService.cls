/**
 * Tickets del panel: issue de GitHub estructurado (lo procesa el pipeline Ayentic) + Dev_Request__c.
 * Callouts SIEMPRE antes del DML: Salesforce no permite un callout después de un DML.
 */
public with sharing class TicketService {
    private static final String LABEL_RESPUESTA = 'respuesta-propuesta';
    /** Marca que el intake busca en los comentarios del issue (ver ayentic-intake.yml). */
    public static final String MARCA_RECHAZO = '<!-- ayentic:respuesta-rechazada -->';
    private static final String TIPO_SIN_ACCION = 'Sin acción requerida';
    private static final String NL = '\n';

    /**
     * Abre el issue, guarda el ticket y adjunta el archivo si lo hay.
     * @param t datos del formulario
     * @return el ticket creado (con su número DR-xxxx)
     */
    public static Dev_Request__c crear(TicketController.TicketInput t) {
        resolverNombres(t.affectedRecords);
        String cuerpo = cuerpoIssue(t);
        Dev_Request__c ticket = new Dev_Request__c(
            Summary__c = t.title,
            Description__c = cuerpo,
            Type__c = t.ticketType,
            Affected_Record__c = resumenAfectados(t.affectedRecords),
            Source__c = 'Salesforce Panel',
            Status__c = TicketEstado.RECIBIDO
        );
        insert as user ticket;
        // El issue se abre después, con el DR-xxxx en el título (ver TicketIssueJob).
        System.enqueueJob(new TicketIssueJob(ticket.Id, '[' + t.ticketType + '] ' + t.title, cuerpo));

        if (String.isNotBlank(t.fileBase64) && String.isNotBlank(t.fileName)) {
            insert as user new ContentVersion(
                Title = t.fileName,
                PathOnClient = t.fileName,
                VersionData = EncodingUtil.base64Decode(t.fileBase64),
                FirstPublishLocationId = ticket.Id
            );
        }
        return new DevRequestSelector().selectById(ticket.Id);
    }

    /**
     * Cierre manual desde el panel: comenta la resolución, cierra el issue y resuelve el ticket.
     * @param ticketId Id del ticket
     * @param tipo tipo de resolución
     * @param nota nota opcional
     */
    public static void cerrar(Id ticketId, String tipo, String nota) {
        String comentario = '**Resolución:** ' + (String.isNotBlank(tipo) ? tipo : 'Sin especificar');
        if (String.isNotBlank(nota)) {
            comentario += NL + NL + nota;
        }
        comentario += NL + NL + '_Cerrado desde el panel de Salesforce._';
        resolver(new DevRequestSelector().selectById(ticketId), tipo, nota, comentario);
    }

    /**
     * La respuesta propuesta sirve: el ticket pasa a Resuelto y se comenta y cierra el issue.
     * @param ticketId Id del ticket (en Respuesta propuesta)
     */
    public static void aceptarRespuesta(Id ticketId) {
        Dev_Request__c ticket = conRespuestaPropuesta(ticketId);
        String tipo = String.isNotBlank(ticket.Resolution_Type__c) ? ticket.Resolution_Type__c : TIPO_SIN_ACCION;
        resolver(
            ticket,
            tipo,
            ticket.Resolution__c,
            '✅ Respuesta aceptada por **' + UserInfo.getName() + '** desde Salesforce. Se cierra el issue.'
        );
    }

    /**
     * La respuesta propuesta no resuelve el caso: comenta el motivo, quita `respuesta-propuesta` y relanza
     * el triage (quitar y volver a poner la label de intake). La marca MARCA_RECHAZO le dice al intake que
     * es un defecto confirmado: no puede volver a responderlo como consulta.
     * @param ticketId Id del ticket (en Respuesta propuesta)
     * @param motivo por qué no resuelve el caso (obligatorio)
     */
    public static void rechazarRespuesta(Id ticketId, String motivo) {
        if (String.isBlank(motivo)) {
            throw new IllegalArgumentException('Indica por qué la respuesta no resuelve tu caso.');
        }
        Dev_Request__c ticket = conRespuestaPropuesta(ticketId);
        if (ticket.GitHub_Issue_Number__c != null) {
            Integer issue = ticket.GitHub_Issue_Number__c.intValue();
            GitHubService.commentIssue(
                issue,
                MARCA_RECHAZO + NL +
                '❌ **Respuesta rechazada** por **' + UserInfo.getName() + '** desde Salesforce: no resuelve su caso.' +
                NL + NL + '> ' + motivo.trim().replace(NL, NL + '> ') +
                NL + NL + '_Se relanza el triage: el rechazo confirma que es un defecto real._'
            );
            GitHubService.removeLabel(issue, LABEL_RESPUESTA);
            GitHubService.removeLabel(issue, GitHubConfig.label());
            GitHubService.addLabels(issue, new List<String>{ GitHubConfig.label() });
        }
        ticket.Status__c = TicketEstado.EN_REVISION;
        ticket.Resolution__c = null;
        ticket.Resolution_Type__c = null;
        ticket.Clasificacion__c = null; // vuelve al triage: lo reclasificará como desarrollo
        update as user ticket;
    }

    /** Callouts (comentario y cierre del issue) y después el DML que resuelve el ticket. */
    private static void resolver(Dev_Request__c ticket, String tipo, String nota, String comentario) {
        if (ticket.GitHub_Issue_Number__c != null) {
            Integer issue = ticket.GitHub_Issue_Number__c.intValue();
            GitHubService.commentIssue(issue, comentario);
            GitHubService.closeIssue(issue);
        }
        ticket.Status__c = TicketEstado.RESUELTO;
        ticket.Resolution_Type__c = tipo;
        ticket.Resolution__c = nota;
        update as user ticket;
    }

    private static Dev_Request__c conRespuestaPropuesta(Id ticketId) {
        Dev_Request__c ticket = new DevRequestSelector().selectById(ticketId);
        if (ticket.Status__c != TicketEstado.RESPUESTA_PROPUESTA) {
            throw new IllegalArgumentException('El ticket ' + ticket.Name + ' no tiene una respuesta propuesta pendiente.');
        }
        return ticket;
    }

    /** Cuerpo Markdown estructurado que el agente de intake analiza. */
    private static String cuerpoIssue(TicketController.TicketInput t) {
        String b;
        if (t.ticketType == 'Incidencia') {
            b = '## 🐞 Incidencia' + NL + NL;
            b += '**Resumen:** ' + t.title + NL + NL;
            b += '### Descripción' + NL + oGuion(t.description) + NL + NL;
            b += '### Pasos para reproducir' + NL + oGuion(t.stepsToReproduce) + NL + NL;
            b += '### Resultado esperado' + NL + oGuion(t.expectedResult) + NL + NL;
            b += '### Registros afectados' + NL + listaAfectados(t.affectedRecords) + NL + NL;
            b +=
                '### Adjuntos' + NL +
                (String.isNotBlank(t.fileName)
                    ? 'Archivo `' + t.fileName + '` adjunto al ticket de Salesforce.'
                    : 'Ninguno') +
                NL + NL;
        } else {
            b = '## ✨ Propuesta de mejora' + NL + NL;
            b += '**Resumen:** ' + t.title + NL + NL;
            b += '### Descripción / objetivo' + NL + oGuion(t.description) + NL + NL;
            b += '### Criterios de aceptación' + NL + oGuion(t.acceptanceCriteria) + NL + NL;
        }
        b += '### Reportado por' + NL + UserInfo.getName() + ' (`' + UserInfo.getUserName() + '`)' + NL + NL;
        b += '---' + NL;
        b +=
            '<!-- ayentic:meta type=' + t.ticketType +
            ' source=salesforce-panel reporter=' + UserInfo.getUserName() + ' -->' + NL;
        b += '_Creado desde el panel de tickets de Salesforce._';
        return b;
    }

    private static String oGuion(String valor) {
        return String.isBlank(valor) ? '_(sin especificar)_' : valor;
    }

    /** Nombre real de cada registro afectado, resuelto en servidor a partir de su Id. */
    private static void resolverNombres(List<TicketController.AffectedRecord> recs) {
        if (recs == null || recs.isEmpty()) {
            return;
        }
        Set<Id> ids = new Set<Id>();
        for (TicketController.AffectedRecord r : recs) {
            ids.add((Id) r.recordId);
        }
        Map<Id, String> nombres = new DevRequestSelector().selectNombres(ids);
        for (TicketController.AffectedRecord r : recs) {
            Id recId = (Id) r.recordId;
            r.objectApiName = String.valueOf(recId.getSObjectType());
            r.label = nombres.containsKey(recId) ? nombres.get(recId) : r.recordId;
        }
    }

    private static String listaAfectados(List<TicketController.AffectedRecord> recs) {
        if (recs == null || recs.isEmpty()) {
            return '_(ninguno)_';
        }
        String base = URL.getOrgDomainUrl().toExternalForm();
        List<String> lineas = new List<String>();
        for (TicketController.AffectedRecord r : recs) {
            String enlace = base + '/lightning/r/' + r.objectApiName + '/' + r.recordId + '/view';
            lineas.add('- **' + r.objectApiName + '** — [' + r.label + '](' + enlace + ') `' + r.recordId + '`');
        }
        return String.join(lineas, NL);
    }

    private static String resumenAfectados(List<TicketController.AffectedRecord> recs) {
        if (recs == null || recs.isEmpty()) {
            return null;
        }
        List<String> partes = new List<String>();
        for (TicketController.AffectedRecord r : recs) {
            partes.add(r.objectApiName + ': ' + r.label);
        }
        return String.join(partes, '; ').abbreviate(255);
    }
}
