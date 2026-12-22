/**
 * Único punto de acceso SOQL a Dev_Request__c (tickets) y a los registros que citan.
 */
public inherited sharing class DevRequestSelector {
    /**
     * Ticket por Id.
     * @param ticketId Id del Dev_Request__c
     * @return el ticket con su estado y su issue
     */
    public Dev_Request__c selectById(Id ticketId) {
        return [
            SELECT Id, Name, Status__c, Resolution__c, Resolution_Type__c, GitHub_Issue_Number__c, GitHub_URL__c,
                Type__c, Summary__c, Description__c
            FROM Dev_Request__c
            WHERE Id = :ticketId
            WITH USER_MODE
            LIMIT 1
        ];
    }

    /**
     * Tickets del usuario actual, los más recientes primero.
     * @return hasta 50 tickets
     */
    public List<Dev_Request__c> selectMine() {
        Id userId = UserInfo.getUserId();
        return [
            SELECT
                Id,
                Name,
                Summary__c,
                Type__c,
                Clasificacion__c,
                Status__c,
                GitHub_Issue_Number__c,
                GitHub_URL__c,
                Resolution__c,
                Resolution_Type__c,
                CreatedDate
            FROM Dev_Request__c
            WHERE CreatedById = :userId
            WITH USER_MODE
            ORDER BY CreatedDate DESC
            LIMIT 50
        ];
    }

    /**
     * Recuento de tickets por clasificación del triage y estado (salud del sistema).
     * @return número de tickets por clave "Clasificacion__c|Status__c" (clasificación vacía = "")
     */
    public Map<String, Integer> countByClasificacionAndStatus() {
        Map<String, Integer> recuento = new Map<String, Integer>();
        for (AggregateResult ar : [
            SELECT Clasificacion__c clasif, Status__c estado, COUNT(Id) total
            FROM Dev_Request__c
            WITH USER_MODE
            GROUP BY Clasificacion__c, Status__c
        ]) {
            String clasif = (String) ar.get('clasif');
            recuento.put((clasif == null ? '' : clasif) + '|' + (String) ar.get('estado'), (Integer) ar.get('total'));
        }
        return recuento;
    }

    /**
     * Últimos tickets de cualquier usuario, los más recientes primero.
     * @param limite número máximo de tickets
     * @return tickets con clasificación, estado e issue
     */
    public List<Dev_Request__c> selectRecent(Integer limite) {
        return [
            SELECT Id, Name, Summary__c, Clasificacion__c, Status__c, Resolution_Type__c, GitHub_URL__c, CreatedDate
            FROM Dev_Request__c
            WITH USER_MODE
            ORDER BY CreatedDate DESC
            LIMIT :limite
        ];
    }

    /**
     * Nombre visible de los registros afectados que cita un ticket.
     * @param recordIds Ids de cualquier objeto con campo Name
     * @return Name por Id (solo los que el usuario puede leer)
     */
    public Map<Id, String> selectNombres(Set<Id> recordIds) {
        Map<Schema.SObjectType, Set<Id>> porTipo = new Map<Schema.SObjectType, Set<Id>>();
        for (Id recordId : recordIds) {
            Schema.SObjectType tipo = recordId.getSObjectType();
            if (!porTipo.containsKey(tipo)) {
                porTipo.put(tipo, new Set<Id>());
            }
            porTipo.get(tipo).add(recordId);
        }
        Map<Id, String> nombres = new Map<Id, String>();
        // ponytail: una SOQL por tipo de objeto; el panel ofrece 5 tipos como máximo
        for (Schema.SObjectType tipo : porTipo.keySet()) {
            List<SObject> registros = Database.queryWithBinds(
                'SELECT Id, Name FROM ' + tipo + ' WHERE Id IN :ids',
                new Map<String, Object>{ 'ids' => porTipo.get(tipo) },
                AccessLevel.USER_MODE
            );
            for (SObject rec : registros) {
                nombres.put(rec.Id, String.valueOf(rec.get('Name')));
            }
        }
        return nombres;
    }
}
