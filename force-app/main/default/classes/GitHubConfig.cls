/**
 * Único punto de lectura de GitHub_Config__mdt (registro Default): repositorio y label de los issues.
 */
public inherited sharing class GitHubConfig {
    private static GitHub_Config__mdt config;

    private static GitHub_Config__mdt get() {
        if (config == null) {
            config = GitHub_Config__mdt.getInstance('Default');
            if (config == null) {
                throw new IllegalArgumentException('Falta el registro Default de GitHub_Config__mdt.');
            }
        }
        return config;
    }

    /** @return propietario del repositorio (usuario u organización de GitHub) */
    public static String propietario() {
        return get().Repo_Owner__c;
    }

    /** @return nombre del repositorio */
    public static String repositorio() {
        return get().Repo_Name__c;
    }

    /** @return label que dispara el workflow de intake */
    public static String label() {
        return get().Default_Label__c;
    }
}
