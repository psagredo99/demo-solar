/**
 * Rendimiento específico (kWh/kWp) desde PVGIS (JRC, Comisión Europea).
 * Si PVGIS no responde se usa un cálculo de respaldo con valores medios.
 */
public with sharing class SolarPvgisService {
    private static final List<Decimal> MONTHLY_SHARE = new List<Decimal>{
        0.055, 0.065, 0.085, 0.090, 0.100, 0.105, 0.110, 0.105, 0.090, 0.075, 0.060, 0.060
    };

    public class YieldResult {
        public Decimal annualPerKwp;
        public List<Decimal> monthlyPerKwp = new List<Decimal>();
        public Boolean fromPvgis = false;
    }

    public static YieldResult getYield(Decimal lat, Decimal lon, Decimal tilt, Decimal aspect) {
        SolarConfig cfg = SolarConfig.get();
        try {
            HttpRequest req = new HttpRequest();
            req.setEndpoint(
                cfg.pvgisUrl +
                '?outputformat=json&peakpower=1' +
                '&lat=' + lat.setScale(5) +
                '&lon=' + lon.setScale(5) +
                '&loss=' + cfg.systemLossPct +
                '&angle=' + tilt.intValue() +
                '&aspect=' + aspect.intValue()
            );
            req.setMethod('GET');
            req.setTimeout(cfg.pvgisTimeoutMs);
            HttpResponse res = new Http().send(req);
            if (res.getStatusCode() == 200) {
                return parse(res.getBody());
            }
        } catch (Exception e) {
            System.debug(LoggingLevel.WARN, 'PVGIS no disponible: ' + e.getMessage());
        }
        return fallback(lat, tilt, aspect);
    }

    @TestVisible
    private static YieldResult parse(String body) {
        Map<String, Object> root = (Map<String, Object>) JSON.deserializeUntyped(body);
        Map<String, Object> outputs = (Map<String, Object>) root.get('outputs');
        Map<String, Object> totals = (Map<String, Object>) ((Map<String, Object>) outputs.get('totals')).get('fixed');
        List<Object> monthly = (List<Object>) ((Map<String, Object>) outputs.get('monthly')).get('fixed');
        YieldResult r = new YieldResult();
        r.annualPerKwp = toDecimal(totals.get('E_y'));
        for (Object m : monthly) {
            r.monthlyPerKwp.add(toDecimal(((Map<String, Object>) m).get('E_m')));
        }
        r.fromPvgis = true;
        return r;
    }

    /** Aproximación media para España: ~1.700 kWh/kWp a 37º N, decreciendo con la latitud. */
    @TestVisible
    private static YieldResult fallback(Decimal lat, Decimal tilt, Decimal aspect) {
        Decimal base = 1700 - 60 * (lat - 37);
        Decimal tiltFactor = tilt <= 30 ? 0.87 + 0.13 * tilt / 30 : 1 - 0.0117 * (tilt - 30);
        Decimal cosAspect = Decimal.valueOf(Math.cos(aspect.doubleValue() * Math.PI / 180));
        Decimal orientationLoss = Math.min(0.7, 0.4 * tilt / 30) * (1 - cosAspect) / 2;
        Decimal annual = Math.max(500.0, base * tiltFactor * (1 - orientationLoss));
        YieldResult r = new YieldResult();
        r.annualPerKwp = annual.setScale(1);
        for (Decimal share : MONTHLY_SHARE) {
            r.monthlyPerKwp.add((r.annualPerKwp * share).setScale(2));
        }
        return r;
    }

    private static Decimal toDecimal(Object o) {
        return o == null ? 0 : Decimal.valueOf(String.valueOf(o));
    }
}