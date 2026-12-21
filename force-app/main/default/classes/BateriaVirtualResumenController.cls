public with sharing class BateriaVirtualResumenController {

    public class ResumenWrapper {
        @AuraEnabled public String bvNombre;
        @AuraEnabled public Decimal balanceDisponible;
        @AuraEnabled public Decimal totalObtenido;
        @AuraEnabled public Decimal totalDisfrutado;
        @AuraEnabled public List<FilaFactura> filas = new List<FilaFactura>();
    }

    public class FilaFactura {
        @AuraEnabled public String fecha;
        @AuraEnabled public Decimal kwhGenerados;
        @AuraEnabled public Decimal eurosGenerados;
        @AuraEnabled public Decimal eurosAcumuladosMes;
    }

    // Devuelve el resumen de la Bateria Virtual + una fila de factura.
    // Usa SOQL DINAMICO a proposito: asi esta clase NO depende de forma dura del
    // objeto BateriaVirtual__c y el reset puede borrar ese objeto sin romper el
    // despliegue de este controlador.
    @AuraEnabled(cacheable=true)
    public static ResumenWrapper getResumen(Id recordId) {
        ResumenWrapper r = new ResumenWrapper();

        List<SObject> bvs;
        try {
            bvs = Database.query(
                'SELECT Name, BalanceActualEurosDisponibles__c, TotalEurosObtenidos__c, ' +
                'TotalEurosDisfrutados__c, EurosGeneradosCS__c, KwhGeneradosCS__c, ' +
                'EurosAcumuladosFactura__c, FechaUltimaModifBalance__c ' +
                'FROM BateriaVirtual__c ORDER BY CreatedDate ASC LIMIT 1'
            );
        } catch (Exception e) {
            return r;
        }

        if (bvs == null || bvs.isEmpty()) {
            return r;
        }

        SObject bv = bvs[0];
        r.bvNombre = (String) bv.get('Name');
        r.balanceDisponible = (Decimal) bv.get('BalanceActualEurosDisponibles__c');
        r.totalObtenido = (Decimal) bv.get('TotalEurosObtenidos__c');
        r.totalDisfrutado = (Decimal) bv.get('TotalEurosDisfrutados__c');

        Date fmod = (Date) bv.get('FechaUltimaModifBalance__c');
        Date fechaFila = (fmod != null) ? fmod : Date.today();

        FilaFactura f = new FilaFactura();
        f.fecha = Datetime.newInstance(fechaFila, Time.newInstance(0, 0, 0, 0)).format('dd/MM/yyyy');
        f.kwhGenerados = (Decimal) bv.get('KwhGeneradosCS__c');
        f.eurosGenerados = (Decimal) bv.get('EurosGeneradosCS__c');
        f.eurosAcumuladosMes = (Decimal) bv.get('EurosAcumuladosFactura__c');
        r.filas.add(f);

        return r;
    }
}