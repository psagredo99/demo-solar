/**
 * Abre el issue de GitHub de un ticket ya guardado, con su número DR-xxxx en el título
 * (los runs de Actions toman el título del issue). Salesforce no permite un callout después de un DML
 * en la misma transacción, así que el panel lo llama en una segunda petición (TicketController.openIssue).
 * Como Queueable solo se usa de reintento si GitHub no responde en esa llamada.
 */
public with sharing class TicketIssueJob implements Queueable, Database.AllowsCallouts {
    private final Id ticketId;

    /**
     * @param ticketId ticket ya insertado
     */
    public TicketIssueJob(Id ticketId) {
        this.ticketId = ticketId;
    }

    public void execute(QueueableContext ctx) {
        abrir(ticketId);
    }

    /**
     * Abre el issue si el ticket aún no tiene. Idempotente: nunca abre dos issues para el mismo ticket.
     * @param ticketId ticket ya insertado
     * @return el ticket con el número y la URL del issue
     */
    public static Dev_Request__c abrir(Id ticketId) {
        DevRequestSelector selector = new DevRequestSelector();
        Dev_Request__c t = selector.selectById(ticketId);
        if (t.GitHub_Issue_Number__c != null) {
            return t;
        }
        GitHubService.IssueResult issue = GitHubService.createIssue(
            t.Name + ' · [' + t.Type__c + '] ' + t.Summary__c,
            t.Description__c,
            new List<String>{ GitHubConfig.label() }
        );
        update as user new Dev_Request__c(
            Id = ticketId,
            GitHub_Issue_Number__c = issue.issueNumber,
            GitHub_URL__c = issue.url
        );
        return selector.selectById(ticketId);
    }
}
