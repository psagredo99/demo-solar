/**
 * Pestaña Config Ticketing: prueba de conexión con GitHub y su último resultado.
 * Ningún secreto se guarda en registros: el token va en la Named Credential GitHub_API.
 */
public with sharing class AyenticAdminService {
    public static final String GITHUB = 'GitHub';
    public static final String OK = 'ok';
    public static final String ERROR = 'error';

    /** @return última prueba de GitHub, o null si nunca se ha probado */
    public static Ayentic_Integration__c ultimaPruebaGitHub() {
        return new AyenticIntegrationSelector().selectByName(GITHUB);
    }

    /**
     * Prueba la Named Credential GitHub_API contra el repositorio configurado y guarda el resultado.
     * Callout primero y DML después; el error se devuelve, no se lanza, para no deshacer el registro.
     * @return mensaje y si la conexión es correcta
     */
    public static AyenticAdminController.Prueba probarGitHub() {
        AyenticAdminController.Prueba prueba = new AyenticAdminController.Prueba();
        try {
            prueba.mensaje = 'Conexión correcta con ' + GitHubService.getRepoFullName();
            prueba.ok = true;
        } catch (Exception e) {
            prueba.mensaje = e.getMessage().abbreviate(255);
            prueba.ok = false;
        }
        Ayentic_Integration__c rec = ultimaPruebaGitHub();
        if (rec == null) {
            rec = new Ayentic_Integration__c(Name = GITHUB);
        }
        rec.Last_Test_Status__c = prueba.ok ? OK : ERROR;
        rec.Last_Test_Date__c = Datetime.now();
        upsert as user rec;
        return prueba;
    }
}
