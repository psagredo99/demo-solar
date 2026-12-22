/**
 * Controlador del LWC ticketPanel. Solo delega en TicketService y DevRequestSelector.
 */
public with sharing class TicketController {
    /** Registro afectado que cita quien abre el ticket. */
    public class AffectedRecord {
        @AuraEnabled
        public String objectApiName { get; set; }
        @AuraEnabled
        public String objectLabel { get; set; }
        @AuraEnabled
        public String recordId { get; set; }
        @AuraEnabled
        public String label { get; set; }
    }

    /** Datos del formulario del panel. */
    public class TicketInput {
        @AuraEnabled
        public String title { get; set; }
        @AuraEnabled
        public String description { get; set; }
        @AuraEnabled
        public String ticketType { get; set; }
        @AuraEnabled
        public List<AffectedRecord> affectedRecords { get; set; }
        @AuraEnabled
        public String stepsToReproduce { get; set; }
        @AuraEnabled
        public String expectedResult { get; set; }
        @AuraEnabled
        public String acceptanceCriteria { get; set; }
        @AuraEnabled
        public String fileName { get; set; }
        @AuraEnabled
        public String fileBase64 { get; set; }
    }

    /**
     * Crea el ticket. El panel abre después su issue con openIssue (otra transacción: callout tras DML).
     * @param input datos del formulario
     * @return el ticket creado
     */
    @AuraEnabled
    public static Dev_Request__c createTicket(TicketInput input) {
        if (input == null || String.isBlank(input.title)) {
            throw new AuraHandledException('El título es obligatorio.');
        }
        try {
            return TicketService.crear(input);
        } catch (Exception e) {
            throw new AuraHandledException('No se pudo crear el ticket: ' + e.getMessage());
        }
    }

    /**
     * Abre el issue de GitHub del ticket al momento, sin pasar por la cola asíncrona.
     * Si GitHub no responde, deja un reintento en segundo plano y devuelve el ticket sin issue
     * (no lanza excepción: desharía el reintento encolado).
     * @param ticketId ticket recién creado
     * @return el ticket; con GitHub_Issue_Number__c si el issue se abrió
     */
    @AuraEnabled
    public static Dev_Request__c openIssue(Id ticketId) {
        try {
            return TicketIssueJob.abrir(ticketId);
        } catch (Exception e) {
            System.enqueueJob(new TicketIssueJob(ticketId));
            return new DevRequestSelector().selectById(ticketId);
        }
    }

    /**
     * Formulario de ejemplo con datos reales de la org (botón Autorrellenar). No crea nada.
     * @param ticketType 'Incidencia' o 'Mejora'
     * @return el formulario relleno o null si la org no tiene datos para ningún caso
     */
    @AuraEnabled
    public static TicketInput getSampleTicket(String ticketType) {
        try {
            return TicketEjemplo.crear(ticketType);
        } catch (Exception e) {
            throw new AuraHandledException('No se pudo preparar el ejemplo: ' + e.getMessage());
        }
    }

    /**
     * Cierra el ticket y su issue de GitHub.
     * @param ticketId Id del ticket
     * @param resolutionType tipo de resolución
     * @param resolutionNote nota opcional
     */
    @AuraEnabled
    public static void closeTicket(Id ticketId, String resolutionType, String resolutionNote) {
        try {
            TicketService.cerrar(ticketId, resolutionType, resolutionNote);
        } catch (Exception e) {
            throw new AuraHandledException('No se pudo cerrar el ticket: ' + e.getMessage());
        }
    }

    /**
     * La respuesta propuesta sirve: resuelve el ticket y cierra el issue.
     * @param ticketId Id del ticket
     */
    @AuraEnabled
    public static void acceptProposedAnswer(Id ticketId) {
        try {
            TicketService.aceptarRespuesta(ticketId);
        } catch (Exception e) {
            throw new AuraHandledException('No se pudo aceptar la respuesta: ' + e.getMessage());
        }
    }

    /**
     * La respuesta propuesta no resuelve el caso: vuelve a revisión y se relanza el triage.
     * @param ticketId Id del ticket
     * @param reason motivo del rechazo (obligatorio)
     */
    @AuraEnabled
    public static void rejectProposedAnswer(Id ticketId, String reason) {
        if (String.isBlank(reason)) {
            throw new AuraHandledException('Indica por qué la respuesta no resuelve tu caso.');
        }
        try {
            TicketService.rechazarRespuesta(ticketId, reason);
        } catch (Exception e) {
            throw new AuraHandledException('No se pudo rechazar la respuesta: ' + e.getMessage());
        }
    }

    /** @return tickets del usuario actual, los más recientes primero */
    @AuraEnabled(cacheable=true)
    public static List<Dev_Request__c> getMyTickets() {
        return new DevRequestSelector().selectMine();
    }
}
