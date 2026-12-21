/**
 * Ticket de ejemplo con datos reales de la org, para rellenar el formulario de la pestaña Tickets en las demos
 * (botón Autorrellenar). Parte de la última simulación solar. No crea nada: solo devuelve el formulario relleno.
 * ponytail: casos fijos en código; pasarlos a Custom Metadata si preventa quiere editarlos sin desplegar.
 */
public with sharing class TicketEjemplo {
    /**
     * @param tipo 'Incidencia' o 'Mejora'
     * @return formulario relleno o null si la org no tiene simulaciones
     */
    public static TicketController.TicketInput crear(String tipo) {
        List<Simulacion_Solar__c> sims = [
            SELECT Id, Name, Municipio__c, Oportunidad__c, Oportunidad__r.Name
            FROM Simulacion_Solar__c
            WITH USER_MODE
            ORDER BY CreatedDate DESC
            LIMIT 1
        ];
        if (sims.isEmpty()) {
            return null;
        }
        return tipo == 'Mejora' ? mejora(sims[0]) : incidencia(sims[0]);
    }

    private static TicketController.TicketInput incidencia(Simulacion_Solar__c s) {
        return ticket('Incidencia',
            'Error al solicitar presupuesto desde la Calculadora Solar',
            'Al pulsar «Enviar solicitud» en el presupuesto de una simulación en ' + s.Municipio__c +
                ' sale un error y no se registra la oportunidad. Me ha pasado con la simulación ' + s.Name + '.',
            new List<String>{
                'Abrir la pestaña Calculadora Solar',
                'Simular una vivienda y pulsar Calcular',
                'Pulsar «Solicitar presupuesto», rellenar los datos y enviar'
            },
            'Que se registre la solicitud y se cree la oportunidad.', null,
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
