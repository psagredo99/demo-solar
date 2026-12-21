/**
 * Parámetros de negocio de la Calculadora Solar, leídos del registro
 * Calculadora_Solar_Config__mdt "Default". Si un valor está vacío se usa
 * el valor inicial del documento funcional (Anexo A).
 */
public with sharing class SolarConfig {
    public static final String RECORD_NAME = 'Default';

    @TestVisible
    private static Calculadora_Solar_Config__mdt testRecord;
    private static SolarConfig instance;

    public Decimal panelPowerW;
    public Decimal panelAreaM2;
    public Decimal usablePitchedPct;
    public Decimal usableFlatPct;
    public Decimal flatTilt;
    public Integer minPanels;
    public Integer maxPanels;
    public Decimal targetCoveragePct;
    public Decimal systemLossPct;
    public Decimal selfAllDayPct;
    public Decimal selfMorningNightPct;
    public Decimal selfMaxOfConsumptionPct;
    public Map<String, Decimal> selfPctBySchedule;
    public Decimal energyPrice;
    public Decimal surplusPrice;
    public Decimal fixedCost;
    public Decimal costPerKwp;
    public Decimal flatExtraCost;
    public Decimal co2PerKwh;
    public Decimal co2PerTree;
    public Decimal kmPerKwh;
    public Decimal kwhPerBarrel;
    public Map<Integer, Decimal> consumptionByPeople;
    public String opportunityStage;
    public Integer closeDays;
    public Integer pvgisTimeoutMs;
    public String pvgisUrl;
    public String nominatimUrl;
    public String appIdentification;

    public static SolarConfig get() {
        if (instance == null) {
            Calculadora_Solar_Config__mdt rec = Test.isRunningTest() && testRecord != null
                ? testRecord
                : Calculadora_Solar_Config__mdt.getInstance(RECORD_NAME);
            instance = new SolarConfig(rec ?? new Calculadora_Solar_Config__mdt());
        }
        return instance;
    }

    @TestVisible
    private static void reset() {
        instance = null;
    }

    private SolarConfig(Calculadora_Solar_Config__mdt r) {
        panelPowerW = r.Potencia_Panel_W__c ?? 450;
        panelAreaM2 = r.Superficie_Panel_m2__c ?? 2.0;
        usablePitchedPct = r.Aprov_Inclinado__c ?? 75;
        usableFlatPct = r.Aprov_Plana__c ?? 50;
        flatTilt = r.Inclinacion_Plana__c ?? 15;
        minPanels = (r.Paneles_Minimos__c ?? 4).intValue();
        maxPanels = (r.Paneles_Maximos__c ?? 30).intValue();
        targetCoveragePct = r.Cobertura_Objetivo__c ?? 70;
        systemLossPct = r.Perdidas_Sistema__c ?? 14;
        selfAllDayPct = r.Autoconsumo_Todo_Dia__c ?? 60;
        selfMorningNightPct = r.Autoconsumo_Manana_Noche__c ?? 40;
        selfMaxOfConsumptionPct = r.Autoconsumo_Max_Consumo__c ?? 60;
        selfPctBySchedule = new Map<String, Decimal>{
            SolarCalculatorService.SCHEDULE_ALL_DAY => selfAllDayPct,
            SolarCalculatorService.SCHEDULE_MORNING_NIGHT => selfMorningNightPct,
            SolarCalculatorService.SCHEDULE_AFTERNOON_NIGHT => r.Autoconsumo_Tarde_Noche__c ?? 35,
            SolarCalculatorService.SCHEDULE_MORNINGS => r.Autoconsumo_Solo_Mananas__c ?? 45,
            SolarCalculatorService.SCHEDULE_AFTERNOONS => r.Autoconsumo_Solo_Tardes__c ?? 40
        };
        energyPrice = r.Precio_Energia__c ?? 0.20;
        surplusPrice = r.Compensacion_Excedentes__c ?? 0.07;
        fixedCost = r.Coste_Fijo__c ?? 1500;
        costPerKwp = r.Coste_kWp__c ?? 1000;
        flatExtraCost = r.Sobrecoste_Plana__c ?? 300;
        co2PerKwh = r.CO2_kWh__c ?? 0.25;
        co2PerTree = r.CO2_Arbol__c ?? 22;
        kmPerKwh = r.Km_kWh__c ?? 6.25;
        kwhPerBarrel = r.kWh_Barril__c ?? 1700;
        consumptionByPeople = new Map<Integer, Decimal>{
            2 => r.Consumo_2_Personas__c ?? 2700,
            3 => r.Consumo_3_Personas__c ?? 3500,
            4 => r.Consumo_4_Personas__c ?? 4200,
            5 => r.Consumo_5_Personas__c ?? 5000
        };
        opportunityStage = String.isBlank(r.Etapa_Oportunidad__c) ? 'Prospecting' : r.Etapa_Oportunidad__c;
        closeDays = (r.Dias_Cierre__c ?? 30).intValue();
        pvgisTimeoutMs = Math.min(120, (r.Timeout_PVGIS_s__c ?? 8).intValue()) * 1000;
        pvgisUrl = String.isBlank(r.URL_PVGIS__c) ? 'https://re.jrc.ec.europa.eu/api/v5_3/PVcalc' : r.URL_PVGIS__c;
        nominatimUrl = String.isBlank(r.URL_Nominatim__c) ? 'https://nominatim.openstreetmap.org/search' : r.URL_Nominatim__c;
        appIdentification = String.isBlank(r.Identificacion_App__c)
            ? 'SolarCalculatorDemo/1.0 (Salesforce demo)'
            : r.Identificacion_App__c;
    }

    public Decimal consumptionFor(Integer people) {
        Integer key = Math.max(2, Math.min(5, people ?? 3));
        return consumptionByPeople.get(key);
    }
}