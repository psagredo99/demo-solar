/**
 * Único punto de acceso SOQL a Ayentic_Integration__c (resultado de la última prueba de conexión).
 */
public inherited sharing class AyenticIntegrationSelector {
    /**
     * @param name nombre de la integración (hoy solo GitHub)
     * @return el registro, o null si nunca se ha probado
     */
    public Ayentic_Integration__c selectByName(String name) {
        List<Ayentic_Integration__c> registros = [
            SELECT Id, Name, Last_Test_Status__c, Last_Test_Date__c
            FROM Ayentic_Integration__c
            WHERE Name = :name
            WITH USER_MODE
            LIMIT 1
        ];
        return registros.isEmpty() ? null : registros[0];
    }
}
