/**
 * Abre el issue de GitHub de un ticket ya guardado, con su número DR-xxxx en el título
 * (los runs de Actions toman el título del issue). Asíncrono porque el número lo da el insert
 * y Salesforce no permite un callout después de un DML en la misma transacción.
 */
public with sharing class TicketIssueJob implements Queueable, Database.AllowsCallouts {
    private final Id ticketId;
    private final String titulo;
    private final String cuerpo;

    /**
     * @param ticketId ticket recién insertado
     * @param titulo título del issue sin el número (p. ej. "[Incidencia] …")
     * @param cuerpo cuerpo del issue en Markdown
     */
    public TicketIssueJob(Id ticketId, String titulo, String cuerpo) {
        this.ticketId = ticketId;
        this.titulo = titulo;
        this.cuerpo = cuerpo;
    }

    public void execute(QueueableContext ctx) {
        String nombre = new DevRequestSelector().selectById(ticketId).Name;
        GitHubService.IssueResult issue = GitHubService.createIssue(
            nombre + ' · ' + titulo,
            cuerpo,
            new List<String>{ GitHubConfig.label() }
        );
        update as user new Dev_Request__c(
            Id = ticketId,
            GitHub_Issue_Number__c = issue.issueNumber,
            GitHub_URL__c = issue.url
        );
    }
}
