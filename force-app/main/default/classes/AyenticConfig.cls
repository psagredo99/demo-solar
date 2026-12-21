/**
 * Único punto de lectura de Ayentic_Config__c: espejo de SOLO LECTURA de .github/ayentic.json.
 * Las reglas del pipeline viven en GitHub y se cambian por PR; el workflow ayentic-config-sync escribe aquí el
 * registro de la organización cuando el cambio llega a main. Nada en Salesforce las edita.
 */
public with sharing class AyenticConfig {
    /** @return reglas sincronizadas (registro de la organización), o null si el workflow nunca ha sincronizado */
    public static Ayentic_Config__c espejo() {
        Ayentic_Config__c s = Ayentic_Config__c.getOrgDefaults();
        return s == null || s.Last_Sync__c == null ? null : s;
    }
}
