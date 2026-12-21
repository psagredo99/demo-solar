/**
 * Ticket de ejemplo con datos reales de la org, para rellenar el formulario de la pestaña Tickets en las demos
 * (botón Autorrellenar). Demo guiada: la incidencia es siempre la del KO de CP-071 del plan de pruebas, sobre la
 * última simulación que se quedó sin oportunidad. No crea nada: solo devuelve el formulario relleno.
 * ponytail: casos fijos en código; pasarlos a Custom Metadata si preventa quiere editarlos sin desplegar.
 */
public with sharing class TicketEjemplo {
    /**
     * @param tipo 'Incidencia' o 'Mejora'
     * @return formulario relleno o null si la org no tiene simulaciones
     */
    public static TicketController.TicketInput crear(String tipo) {
        Boolean esIncidencia = tipo != 'Mejora';
        // La incidencia parte de la simulación del KO (sin oportunidad); la mejora, de la última con oportunidad
        List<Simulacion_Solar__c> sims = esIncidencia
            ? [SELECT Id, Name, Municipio__c, Calle__c, Numero__c, Oportunidad__c, Oportunidad__r.Name
               FROM Simulacion_Solar__c WHERE Oportunidad__c = null WITH USER_MODE ORDER BY CreatedDate DESC LIMIT 1]
            : [SELECT Id, Name, Municipio__c, Calle__c, Numero__c, Oportunidad__c, Oportunidad__r.Name
               FROM Simulacion_Solar__c WITH USER_MODE ORDER BY CreatedDate DESC LIMIT 1];
        if (sims.isEmpty()) {
            return null;
        }
        return esIncidencia ? incidencia(sims[0]) : mejora(sims[0]);
    }

    private static TicketController.TicketInput incidencia(Simulacion_Solar__c s) {
        String vivienda = String.isBlank(s.Calle__c)
            ? 'la vivienda de la simulación'
            : 'la vivienda de ' + s.Calle__c + (String.isBlank(s.Numero__c) ? '' : ' ' + s.Numero__c) + ', ' + s.Municipio__c;
        return ticket('Incidencia',
            'Error al pedir presupuesto si acepto las comunicaciones comerciales',
            'Al ejecutar el plan de pruebas (CP-071 · Consentimiento comercial opcional), la solicitud de presupuesto falla ' +
                'si se marca «Acepto recibir comunicaciones comerciales»: sale «Se ha producido un error inesperado: ' +
                'Attempt to de-reference a null object» y no se crea la oportunidad. Sin marcar la casilla funciona. ' +
                'Simulación afectada: ' + s.Name + ' (' + s.Municipio__c + ').',
            new List<String>{
                'Simular en la Calculadora Solar ' + vivienda + ' y pulsar Calcular',
                'Pulsar «Solicitar presupuesto», rellenar los datos y aceptar la privacidad',
                'Marcar «Acepto recibir comunicaciones comerciales» y pulsar «Enviar solicitud»'
            },
            'Que la solicitud se registre igual que sin la casilla: oportunidad creada y el consentimiento guardado en el contacto.',
            null,
            new List<TicketController.AffectedRecord>{ afectado('Simulacion_Solar__c', 'Simulación Solar', s.Id, s.Name) });
    }

    private static TicketController.TicketInput mejora(Simulacion_Solar__c s) {
        List<TicketController.AffectedRecord> afectados = new List<TicketController.AffectedRecord>{
            afectado('Simulacion_Solar__c', 'Simulación Solar', s.Id, s.Name)
        };
        if (s.Oportunidad__c != null) {
            afectados.add(afectado('Opportunity', 'Oportunidad', s.Oportunidad__c, s.Oportunidad__r.Name));
        }
        return ticket('Mejora',
            'Ver la producción y el ahorro de la simulación en la oportunidad',
            'Cuando llamo al cliente desde la oportunidad tengo que abrir la simulación para ver cuánto va a producir ' +
                'y ahorrar. Quiero verlo en la propia oportunidad.',
            null, null,
            '- La oportunidad muestra la producción anual (kWh), el ahorro anual (€) y el retorno (años) de su simulación.\n' +
                '- Los valores salen de la simulación enlazada, sin copiarlos a mano.',
            afectados);
    }

    private static TicketController.TicketInput ticket(String tipo, String titulo, String descripcion, List<String> pasos,
            String esperado, String criterios, List<TicketController.AffectedRecord> afectados) {
        TicketController.TicketInput t = new TicketController.TicketInput();
        t.ticketType = tipo;
        t.title = titulo;
        t.description = descripcion;
        t.stepsToReproduce = pasos == null ? null : String.join(pasos, '\n');
        t.expectedResult = esperado;
        t.acceptanceCriteria = criterios;
        t.affectedRecords = afectados;
        return t;
    }

    private static TicketController.AffectedRecord afectado(String api, String etiqueta, Id recordId, String nombre) {
        TicketController.AffectedRecord a = new TicketController.AffectedRecord();
        a.objectApiName = api;
        a.objectLabel = etiqueta;
        a.recordId = recordId;
        a.label = nombre;
        return a;
    }
}
