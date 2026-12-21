/** Controlador del componente LWC solarCalculator. */
public with sharing class SolarCalculatorController {
    public class UiConfig {
        @AuraEnabled public Map<Integer, Decimal> consumptionByPeople;
        @AuraEnabled public Integer minPanels;
    }

    @AuraEnabled(cacheable=true)
    public static UiConfig getUiConfig() {
        SolarConfig cfg = SolarConfig.get();
        UiConfig ui = new UiConfig();
        ui.consumptionByPeople = cfg.consumptionByPeople;
        ui.minPanels = cfg.minPanels;
        return ui;
    }

    @AuraEnabled
    public static List<SolarGeocodingService.AddressResult> searchAddress(String query) {
        try {
            return SolarGeocodingService.search(query);
        } catch (Exception e) {
            throw auraError(e);
        }
    }

    @AuraEnabled
    public static SolarCalculatorService.CalculationResult calculate(String inputJson) {
        try {
            SolarCalculatorService.CalculationInput input = (SolarCalculatorService.CalculationInput) JSON.deserialize(
                inputJson,
                SolarCalculatorService.CalculationInput.class
            );
            return SolarCalculatorService.calculateAndSave(input);
        } catch (Exception e) {
            throw auraError(e);
        }
    }

    @AuraEnabled
    public static Id requestQuote(Id simulationId, String requestJson) {
        try {
            SolarQuoteService.QuoteRequest req = (SolarQuoteService.QuoteRequest) JSON.deserialize(
                requestJson,
                SolarQuoteService.QuoteRequest.class
            );
            return SolarQuoteService.requestQuote(simulationId, req);
        } catch (Exception e) {
            throw auraError(e);
        }
    }

    private static AuraHandledException auraError(Exception e) {
        String message = e instanceof SolarException ? e.getMessage() : 'Se ha producido un error inesperado: ' + e.getMessage();
        AuraHandledException ex = new AuraHandledException(message);
        ex.setMessage(message);
        return ex;
    }
}