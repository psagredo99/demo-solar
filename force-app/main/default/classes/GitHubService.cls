/**
 * Cliente mínimo de la API REST de GitHub (issues) mediante la Named Credential GitHub_API.
 * Las llamadas van SIEMPRE antes de cualquier DML de la transacción.
 */
public with sharing class GitHubService {
    public class GitHubException extends Exception {
    }

    /** Resultado de crear un issue. */
    public class IssueResult {
        @AuraEnabled
        public Integer issueNumber { get; set; }
        @AuraEnabled
        public String url { get; set; }
    }

    /**
     * Crea un issue.
     * @param title título
     * @param body cuerpo en Markdown
     * @param labels labels del issue
     * @return número y URL del issue
     */
    public static IssueResult createIssue(String title, String body, List<String> labels) {
        String payload = JSON.serialize(
            new Map<String, Object>{ 'title' => title, 'body' => (body == null ? '' : body), 'labels' => labels }
        );
        HttpResponse res = send('POST', '/issues', payload, new Set<Integer>{ 201 });
        Map<String, Object> resp = (Map<String, Object>) JSON.deserializeUntyped(res.getBody());
        IssueResult result = new IssueResult();
        result.issueNumber = (Integer) resp.get('number');
        result.url = (String) resp.get('html_url');
        return result;
    }

    /** Comenta en un issue. */
    public static void commentIssue(Integer issueNumber, String body) {
        send(
            'POST',
            '/issues/' + issueNumber + '/comments',
            JSON.serialize(new Map<String, Object>{ 'body' => body }),
            new Set<Integer>{ 201 }
        );
    }

    /** Cierra un issue. */
    public static void closeIssue(Integer issueNumber) {
        send('PATCH', '/issues/' + issueNumber, '{"state":"closed"}', new Set<Integer>{ 200 });
    }

    /** Añade labels a un issue. Volver a poner la label de intake relanza el triage. */
    public static void addLabels(Integer issueNumber, List<String> labels) {
        send(
            'POST',
            '/issues/' + issueNumber + '/labels',
            JSON.serialize(new Map<String, Object>{ 'labels' => labels }),
            new Set<Integer>{ 200 }
        );
    }

    /** @return owner/repo del repositorio configurado; lanza GitHubException si no hay acceso. */
    public static String getRepoFullName() {
        HttpResponse res = send('GET', '', null, new Set<Integer>{ 200 });
        return (String) ((Map<String, Object>) JSON.deserializeUntyped(res.getBody())).get('full_name');
    }

    /** Quita una label de un issue (idempotente: 404 tolerado). */
    public static void removeLabel(Integer issueNumber, String labelName) {
        send(
            'DELETE',
            '/issues/' + issueNumber + '/labels/' + EncodingUtil.urlEncode(labelName, 'UTF-8'),
            null,
            new Set<Integer>{ 200, 404 }
        );
    }

    private static HttpResponse send(String method, String path, String body, Set<Integer> okCodes) {
        HttpRequest req = new HttpRequest();
        req.setEndpoint(
            'callout:GitHub_API/repos/' + GitHubConfig.propietario() + '/' + GitHubConfig.repositorio() + path
        );
        req.setMethod(method);
        req.setHeader('Accept', 'application/vnd.github+json');
        req.setHeader('X-GitHub-Api-Version', '2022-11-28');
        req.setHeader('User-Agent', 'demo-solar');
        if (body != null) {
            req.setHeader('Content-Type', 'application/json');
            req.setBody(body);
        }
        HttpResponse res = new Http().send(req);
        if (!okCodes.contains(res.getStatusCode())) {
            throw new GitHubException('GitHub ' + method + ' ' + path + ': ' + res.getStatusCode() + ' ' + res.getBody());
        }
        return res;
    }
}
