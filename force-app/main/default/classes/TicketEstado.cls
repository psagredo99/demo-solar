/**
 * Valores de Dev_Request__c.Status__c (API en inglés, etiquetas en español).
 * Apex escribe los del panel; los workflows de GitHub escriben el resto.
 */
public inherited sharing class TicketEstado {
    public static final String RECIBIDO = 'New';
    public static final String EN_REVISION = 'In Progress';
    public static final String RESPUESTA_PROPUESTA = 'Answer Proposed';
    public static final String EN_DESARROLLO = 'PR Open';
    public static final String EN_PRUEBAS = 'Deployed (DEV)';
    public static final String VALIDANDO = 'Promoted (UAT)';
    public static final String RESUELTO = 'Done';
}
