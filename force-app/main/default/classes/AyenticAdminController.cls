/**
 * Controlador del LWC ayenticAdminPanel (pestaña Config Ticketing). Solo lectura y delega: espejo de las reglas
 * del pipeline (viven en GitHub, .github/ayentic.json), prueba de conexión y recuentos de tickets.
 * El acceso lo da el permission set Ayentic_Admin.
 */
public with sharing class AyenticAdminController {
    /** Reglas del pipeline (espejo) y repositorio donde se editan (GitHub_Config__mdt). */
    public class Reglas {
        /** Registro de la organización de Ayentic_Config__c; null si nunca se ha sincronizado. */
        @AuraEnabled
        public Ayentic_Config__c espejo { get; set; }
        @AuraEnabled
        public String repositorio { get; set; }
        @AuraEnabled
        public String label { get; set; }
    }

    /** Resultado de una prueba de conexión. */
    public class Prueba {
        @AuraEnabled
        public Boolean ok { get; set; }
        @AuraEnabled
        public String mensaje { get; set; }
    }

    /** @return reglas sincronizadas desde GitHub y el repositorio (owner/repo) y label del pipeline */
    @AuraEnabled(cacheable=true)
    public static Reglas getPipelineRules() {
        Reglas r = new Reglas();
        r.espejo = AyenticConfig.espejo();
        r.repositorio = GitHubConfig.propietario() + '/' + GitHubConfig.repositorio();
        r.label = GitHubConfig.label();
        return r;
    }

    /** @return última prueba de conexión con GitHub, o null si nunca se ha probado */
    @AuraEnabled(cacheable=true)
    public static Ayentic_Integration__c getGitHubStatus() {
        return AyenticAdminService.ultimaPruebaGitHub();
    }

    /** @return resultado de probar GitHub_API contra el repositorio configurado */
    @AuraEnabled
    public static Prueba testGitHubConnection() {
        return AyenticAdminService.probarGitHub();
    }

    /** @return número de tickets por clave "Clasificacion__c|Status__c" */
    @AuraEnabled(cacheable=true)
    public static Map<String, Integer> getTicketCounts() {
        return new DevRequestSelector().countByClasificacionAndStatus();
    }

    /** @return los 6 últimos tickets, para la actividad reciente del resumen */
    @AuraEnabled(cacheable=true)
    public static List<Dev_Request__c> getRecentTickets() {
        return new DevRequestSelector().selectRecent(6);
    }
}
