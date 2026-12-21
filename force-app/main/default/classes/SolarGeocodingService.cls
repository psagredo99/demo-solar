/**
 * Búsqueda de direcciones en OpenStreetMap Nominatim (limitada a España).
 * Política de uso: sin autocompletado, máx. 1 petición/s y aplicación identificada.
 */
public with sharing class SolarGeocodingService {
    public static final String MSG_EMPTY = 'Introduce una dirección';
    public static final String MSG_NOT_FOUND = 'No hemos encontrado esa dirección. Prueba a añadir el municipio.';
    public static final String MSG_SERVICE = 'El servicio de direcciones no responde. Inténtalo de nuevo en unos segundos.';

    public class AddressResult {
        @AuraEnabled public String label;
        @AuraEnabled public String street;
        @AuraEnabled public String houseNumber;
        @AuraEnabled public String postalCode;
        @AuraEnabled public String city;
        @AuraEnabled public String province;
        @AuraEnabled public Decimal lat;
        @AuraEnabled public Decimal lon;
    }

    public static List<AddressResult> search(String query) {
        String q = query == null ? '' : query.trim();
        if (String.isBlank(q)) {
            throw new SolarException(MSG_EMPTY);
        }
        SolarConfig cfg = SolarConfig.get();
        HttpRequest req = new HttpRequest();
        req.setEndpoint(
            cfg.nominatimUrl +
            '?format=jsonv2&addressdetails=1&limit=5&countrycodes=es&accept-language=es&q=' +
            EncodingUtil.urlEncode(q.left(200), 'UTF-8')
        );
        req.setMethod('GET');
        req.setHeader('User-Agent', cfg.appIdentification);
        req.setHeader('Accept', 'application/json');
        req.setTimeout(10000);

        HttpResponse res;
        try {
            res = new Http().send(req);
        } catch (CalloutException e) {
            throw new SolarException(MSG_SERVICE);
        }
        if (res.getStatusCode() != 200) {
            throw new SolarException(MSG_SERVICE);
        }
        List<AddressResult> results = parse(res.getBody());
        if (results.isEmpty()) {
            throw new SolarException(MSG_NOT_FOUND);
        }
        return results;
    }

    @TestVisible
    private static List<AddressResult> parse(String body) {
        List<AddressResult> results = new List<AddressResult>();
        List<Object> items;
        try {
            items = (List<Object>) JSON.deserializeUntyped(body);
        } catch (Exception e) {
            throw new SolarException(MSG_SERVICE);
        }
        for (Object o : items) {
            Map<String, Object> item = (Map<String, Object>) o;
            Map<String, Object> addr = (Map<String, Object>) (item.get('address') ?? new Map<String, Object>());
            AddressResult r = new AddressResult();
            r.street = firstOf(addr, new List<String>{ 'road', 'pedestrian', 'square', 'neighbourhood', 'suburb' });
            r.houseNumber = (String) addr.get('house_number');
            r.postalCode = (String) addr.get('postcode');
            r.city = firstOf(addr, new List<String>{ 'city', 'town', 'village', 'municipality', 'hamlet' });
            r.province = firstOf(addr, new List<String>{ 'province', 'county', 'state' });
            r.lat = Decimal.valueOf((String) item.get('lat'));
            r.lon = Decimal.valueOf((String) item.get('lon'));
            r.label = ((String) item.get('display_name') ?? '').removeEnd(', España');
            results.add(r);
        }
        return results;
    }

    private static String firstOf(Map<String, Object> addr, List<String> keys) {
        for (String k : keys) {
            if (addr.get(k) != null) {
                return (String) addr.get(k);
            }
        }
        return null;
    }
}