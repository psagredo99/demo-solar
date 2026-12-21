/**
 * Motor de cálculo de la Calculadora Solar y registro de la Simulación Solar
 * (RN-20 a RN-22).
 */
public with sharing class SolarCalculatorService {
    public static final String SCHEDULE_ALL_DAY = 'Todo el día';
    public static final String SCHEDULE_MORNING_NIGHT = 'Mañana y noche';
    public static final String SCHEDULE_AFTERNOON_NIGHT = 'Tardes y noches';
    public static final String SCHEDULE_MORNINGS = 'Solo mañanas';
    public static final String SCHEDULE_AFTERNOONS = 'Solo tardes';
    public static final String STATUS_SIMULATED = 'Simulada';
    public static final String STATUS_NOT_VIABLE = 'No viable';
    public static final String STATUS_QUOTE = 'Presupuesto solicitado';

    public static final String MSG_PVGIS = 'No hemos podido consultar PVGIS; la producción se ha estimado con valores medios.';
    public static final String MSG_LIMITED = 'La instalación está limitada por la superficie disponible.';
    public static final String MSG_NORTH = 'Orientación poco favorable: el rendimiento será bajo.';
    public static final String MSG_SMALL = 'Superficie muy pequeña para una instalación.';
    public static final String MSG_NOT_VIABLE = 'La superficie marcada no permite instalar el mínimo de {0} paneles.';

    public class CalculationInput {
        public Id simulationId;
        public String address;
        public String street;
        public String houseNumber;
        public String postalCode;
        public String city;
        public String province;
        public Decimal lat;
        public Decimal lon;
        public String roofPoints;
        public Decimal centerLat;
        public Decimal centerLon;
        public Decimal area;
        public Integer tilt;
        public Integer orientation;
        public Boolean knowsConsumption;
        public Integer people;
        public Integer annualConsumption;
        public String schedule;
    }

    public class Warning {
        @AuraEnabled public String type;
        @AuraEnabled public String message;
        public Warning(String type, String message) {
            this.type = type;
            this.message = message;
        }
    }

    public class CalculationResult {
        @AuraEnabled public Id simulationId;
        @AuraEnabled public String simulationName;
        @AuraEnabled public String status;
        @AuraEnabled public Boolean viable;
        @AuraEnabled public Boolean fromPvgis;
        @AuraEnabled public Decimal consumption;
        @AuraEnabled public Integer panels;
        @AuraEnabled public Decimal kwp;
        @AuraEnabled public Decimal specificYield;
        @AuraEnabled public Decimal annualProduction;
        @AuraEnabled public Decimal selfConsumed;
        @AuraEnabled public Decimal surplus;
        @AuraEnabled public Decimal savings;
        @AuraEnabled public Decimal savingsPct;
        @AuraEnabled public Decimal paybackYears;
        @AuraEnabled public Decimal investment;
        @AuraEnabled public Decimal selfConsumptionPct;
        @AuraEnabled public Decimal surplusPct;
        @AuraEnabled public Decimal co2Kg;
        @AuraEnabled public Decimal trees;
        @AuraEnabled public Decimal evKm;
        @AuraEnabled public Decimal barrels;
        @AuraEnabled public List<Decimal> monthlyProduction = new List<Decimal>();
        @AuraEnabled public Decimal monthlyConsumption;
        @AuraEnabled public List<Warning> warnings = new List<Warning>();
        @AuraEnabled public Id opportunityId;
    }

    /** Valida, calcula y guarda la simulación. */
    public static CalculationResult calculateAndSave(CalculationInput input) {
        validate(input);
        SolarConfig cfg = SolarConfig.get();
        Boolean flat = input.tilt == 0;
        SolarPvgisService.YieldResult yieldResult;
        if (maxPanelsBySurface(input, cfg) >= cfg.minPanels) {
            yieldResult = SolarPvgisService.getYield(
                input.centerLat ?? input.lat,
                input.centerLon ?? input.lon,
                flat ? cfg.flatTilt : input.tilt,
                flat ? 0 : input.orientation
            );
        }
        CalculationResult result = calculate(input, cfg, yieldResult);
        save(input, result);
        return result;
    }

    @TestVisible
    private static void validate(CalculationInput i) {
        if (i == null || i.lat == null || i.lon == null || String.isBlank(i.address)) {
            throw new SolarException('Falta la dirección de la vivienda.');
        }
        if (i.area == null || i.area <= 0) {
            throw new SolarException('Marca la superficie del tejado.');
        }
        if (!new Set<Integer>{ 0, 30, 60, 90 }.contains(i.tilt)) {
            throw new SolarException('Inclinación no válida.');
        }
        i.orientation = i.tilt == 0 ? 0 : (i.orientation ?? 0);
        if (i.orientation < -180 || i.orientation > 180) {
            throw new SolarException('Orientación no válida.');
        }
        i.knowsConsumption = i.knowsConsumption ?? true;
        if (i.knowsConsumption && (i.annualConsumption == null || i.annualConsumption < 500 || i.annualConsumption > 50000)) {
            throw new SolarException('El consumo anual debe estar entre 500 y 50.000 kWh.');
        }
        if (!i.knowsConsumption) {
            i.people = Math.max(2, Math.min(5, i.people ?? 3));
        }
        if (!SolarConfig.get().selfPctBySchedule.containsKey(i.schedule)) {
            i.schedule = SCHEDULE_ALL_DAY;
        }
    }

    private static Integer maxPanelsBySurface(CalculationInput i, SolarConfig cfg) {
        Decimal usablePct = i.tilt == 0 ? cfg.usableFlatPct : cfg.usablePitchedPct;
        return (i.area * usablePct / 100 / cfg.panelAreaM2).round(System.RoundingMode.FLOOR).intValue();
    }

    @TestVisible
    private static Boolean isNorthFacing(Integer tilt, Integer orientation) {
        return tilt != 0 && Math.abs(orientation) > 112.5;
    }

    @TestVisible
    private static CalculationResult calculate(CalculationInput i, SolarConfig cfg, SolarPvgisService.YieldResult y) {
        CalculationResult r = new CalculationResult();
        Boolean flat = i.tilt == 0;
        r.consumption = i.knowsConsumption ? Decimal.valueOf(i.annualConsumption) : cfg.consumptionFor(i.people);

        if (isNorthFacing(i.tilt, i.orientation)) {
            r.warnings.add(new Warning('warning', MSG_NORTH));
        }
        if (i.area < 8) {
            r.warnings.add(new Warning('warning', MSG_SMALL));
        }

        Integer maxBySurface = maxPanelsBySurface(i, cfg);
        if (maxBySurface < cfg.minPanels || y == null) {
            r.viable = false;
            r.status = STATUS_NOT_VIABLE;
            r.warnings.add(new Warning('error', String.format(MSG_NOT_VIABLE, new List<Object>{ cfg.minPanels })));
            return r;
        }

        r.viable = true;
        r.status = STATUS_SIMULATED;
        r.fromPvgis = y.fromPvgis;
        if (!y.fromPvgis) {
            List<Warning> previous = r.warnings;
            r.warnings = new List<Warning>{ new Warning('info', MSG_PVGIS) };
            r.warnings.addAll(previous);
        }

        Decimal panelKw = cfg.panelPowerW / 1000;
        Decimal target = r.consumption * cfg.targetCoveragePct / 100;
        Integer needed = (target / (y.annualPerKwp * panelKw)).round(System.RoundingMode.CEILING).intValue();
        Integer panels = Math.min(Math.max(needed, cfg.minPanels), cfg.maxPanels);
        if (panels > maxBySurface) {
            panels = maxBySurface;
            r.warnings.add(new Warning('warning', MSG_LIMITED));
        }

        r.panels = panels;
        r.kwp = (panels * panelKw).setScale(2);
        r.specificYield = y.annualPerKwp.setScale(1);
        Decimal production = r.kwp * y.annualPerKwp;
        Decimal selfPct = cfg.selfPctBySchedule.get(i.schedule);
        Decimal selfConsumed = Math.min(production * selfPct / 100, r.consumption * cfg.selfMaxOfConsumptionPct / 100);
        Decimal surplus = production - selfConsumed;
        Decimal savings = selfConsumed * cfg.energyPrice + surplus * cfg.surplusPrice;
        Decimal investment = cfg.fixedCost + r.kwp * cfg.costPerKwp + (flat ? cfg.flatExtraCost : 0);
        Decimal co2 = production * cfg.co2PerKwh;

        r.annualProduction = production.setScale(0);
        r.selfConsumed = selfConsumed.setScale(0);
        r.surplus = surplus.setScale(0);
        r.savings = savings.setScale(0);
        r.savingsPct = Math.min(100.0, savings / (r.consumption * cfg.energyPrice) * 100).setScale(1);
        r.investment = investment.setScale(0);
        r.paybackYears = savings > 0 ? (investment / savings).setScale(1) : null;
        r.selfConsumptionPct = (selfConsumed / r.consumption * 100).setScale(1);
        r.surplusPct = production > 0 ? (surplus / production * 100).setScale(1) : 0.0;
        r.co2Kg = co2.setScale(0);
        r.trees = (co2 / cfg.co2PerTree).setScale(0);
        r.evKm = (surplus * cfg.kmPerKwh).setScale(0);
        r.barrels = (production / cfg.kwhPerBarrel).setScale(1);
        for (Decimal m : y.monthlyPerKwp) {
            r.monthlyProduction.add((m * r.kwp).setScale(0));
        }
        r.monthlyConsumption = (r.consumption / 12).setScale(0);
        return r;
    }

    private static void save(CalculationInput i, CalculationResult r) {
        Simulacion_Solar__c sim = new Simulacion_Solar__c();
        if (i.simulationId != null) {
            List<Simulacion_Solar__c> existing = [
                SELECT Id, Oportunidad__c
                FROM Simulacion_Solar__c
                WHERE Id = :i.simulationId
                WITH USER_MODE
                LIMIT 1
            ];
            if (!existing.isEmpty() && existing[0].Oportunidad__c == null) {
                sim.Id = existing[0].Id;
            }
        }
        sim.Direccion__c = i.address.left(255);
        sim.Calle__c = i.street?.left(255);
        sim.Numero__c = i.houseNumber?.left(20);
        sim.Codigo_Postal__c = i.postalCode?.left(10);
        sim.Municipio__c = i.city?.left(100);
        sim.Provincia__c = i.province?.left(100);
        sim.Latitud__c = i.lat;
        sim.Longitud__c = i.lon;
        sim.Latitud_Centro_Tejado__c = i.centerLat;
        sim.Longitud_Centro_Tejado__c = i.centerLon;
        sim.Puntos_Tejado__c = i.roofPoints;
        sim.Superficie_m2__c = i.area.setScale(1);
        sim.Inclinacion__c = i.tilt;
        sim.Orientacion__c = i.orientation;
        sim.Conoce_Consumo__c = i.knowsConsumption;
        sim.Personas_Hogar__c = i.knowsConsumption ? null : i.people;
        sim.Consumo_Anual_kWh__c = r.consumption;
        sim.Horario__c = i.schedule;
        sim.Estado__c = r.status;
        sim.Numero_Paneles__c = r.panels;
        sim.Potencia_kWp__c = r.kwp;
        sim.Rendimiento_Especifico__c = r.specificYield;
        sim.Produccion_Anual_kWh__c = r.annualProduction;
        sim.Ahorro_Anual__c = r.savings;
        sim.Porcentaje_Ahorro__c = r.savingsPct;
        sim.Retorno_Anos__c = r.paybackYears;
        sim.Inversion_Estimada__c = r.investment;
        sim.Porcentaje_Autoconsumo__c = r.selfConsumptionPct;
        sim.Porcentaje_Excedente__c = r.surplusPct;
        sim.CO2_Evitado_kg__c = r.co2Kg;
        sim.Arboles_Equivalentes__c = r.trees;
        sim.Km_Coche_Electrico__c = r.evKm;
        sim.Barriles_Petroleo__c = r.barrels;
        sim.Produccion_Mensual__c = r.viable ? JSON.serialize(r.monthlyProduction) : null;
        sim.Fuente_Datos__c = r.viable ? (r.fromPvgis ? 'PVGIS' : 'Estimación media') : null;
        List<String> messages = new List<String>();
        for (Warning w : r.warnings) {
            messages.add(w.message);
        }
        sim.Avisos__c = String.join(messages, '\n');

        if (sim.Id == null) {
            Database.insert(sim, AccessLevel.USER_MODE);
        } else {
            Database.update(sim, AccessLevel.USER_MODE);
        }
        r.simulationId = sim.Id;
        r.simulationName = [SELECT Name FROM Simulacion_Solar__c WHERE Id = :sim.Id WITH USER_MODE].Name;
    }
}