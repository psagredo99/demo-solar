@IsTest
private class SolarCalculatorTest {
    private static final String NOMINATIM_BODY =
        '[{"lat":"37.3993595","lon":"-5.9998160","display_name":"Calle Torneo, 20, Sevilla, Andalucía, 41002, España",' +
        '"address":{"road":"Calle Torneo","house_number":"20","city":"Sevilla","province":"Sevilla","postcode":"41002"}}]';

    private class ServiceMock implements HttpCalloutMock {
        Integer geoStatus = 200;
        String geoBody = NOMINATIM_BODY;
        Integer pvgisStatus = 200;
        Decimal yearly = 1666.9;
        Boolean throwCallout = false;

        public HttpResponse respond(HttpRequest req) {
            if (throwCallout) {
                throw new CalloutException('Read timed out');
            }
            HttpResponse res = new HttpResponse();
            if (req.getEndpoint().contains('nominatim')) {
                System.assertEquals(SolarConfig.get().appIdentification, req.getHeader('User-Agent'));
                res.setStatusCode(geoStatus);
                res.setBody(geoBody);
            } else {
                res.setStatusCode(pvgisStatus);
                List<String> months = new List<String>();
                for (Integer m = 1; m <= 12; m++) {
                    months.add('{"month":' + m + ',"E_m":' + (yearly / 12).setScale(2) + '}');
                }
                res.setBody(
                    '{"outputs":{"totals":{"fixed":{"E_y":' + yearly + '}},"monthly":{"fixed":[' + String.join(months, ',') + ']}}}'
                );
            }
            return res;
        }
    }

    @TestSetup
    static void assignPermissionSet() {
        Id psId = [SELECT Id FROM PermissionSet WHERE Name = 'Calculadora_Solar'].Id;
        if ([SELECT COUNT() FROM PermissionSetAssignment WHERE AssigneeId = :UserInfo.getUserId() AND PermissionSetId = :psId] == 0) {
            insert new PermissionSetAssignment(AssigneeId = UserInfo.getUserId(), PermissionSetId = psId);
        }
    }

    private static ServiceMock mock(Decimal yearly) {
        ServiceMock m = new ServiceMock();
        m.yearly = yearly;
        Test.setMock(HttpCalloutMock.class, m);
        return m;
    }

    private static SolarCalculatorService.CalculationInput input(Decimal area, Integer consumption) {
        SolarCalculatorService.CalculationInput i = new SolarCalculatorService.CalculationInput();
        i.address = 'Calle Torneo, 20, Sevilla';
        i.street = 'Calle Torneo';
        i.houseNumber = '20';
        i.postalCode = '41002';
        i.city = 'Sevilla';
        i.province = 'Sevilla';
        i.lat = 37.3993595;
        i.lon = -5.999816;
        i.centerLat = 37.39936;
        i.centerLon = -5.99982;
        i.roofPoints = '[[37.1,-5.9],[37.2,-5.9],[37.2,-5.8]]';
        i.area = area;
        i.tilt = 30;
        i.orientation = 0;
        i.knowsConsumption = true;
        i.annualConsumption = consumption;
        i.schedule = SolarCalculatorService.SCHEDULE_ALL_DAY;
        return i;
    }

    private static SolarCalculatorService.CalculationResult calc(SolarCalculatorService.CalculationInput i) {
        return SolarCalculatorController.calculate(JSON.serialize(i));
    }

    private static String quoteJson(String email) {
        SolarQuoteService.QuoteRequest q = new SolarQuoteService.QuoteRequest();
        q.firstName = 'Lucía';
        q.lastName = 'García Pérez';
        q.email = email;
        q.phone = '+34 600 123 456';
        q.privacyAccepted = true;
        q.marketingAccepted = true;
        return JSON.serialize(q);
    }

    private static Boolean hasWarning(SolarCalculatorService.CalculationResult r, String message) {
        for (SolarCalculatorService.Warning w : r.warnings) {
            if (w.message == message) {
                return true;
            }
        }
        return false;
    }

    @IsTest
    static void searchAddressReturnsParsedResults() {
        mock(1666.9);
        Test.startTest();
        List<SolarGeocodingService.AddressResult> results = SolarCalculatorController.searchAddress('Calle Torneo 20, Sevilla');
        Test.stopTest();
        Assert.areEqual(1, results.size());
        Assert.areEqual('Calle Torneo', results[0].street);
        Assert.areEqual('20', results[0].houseNumber);
        Assert.areEqual('Sevilla', results[0].city);
        Assert.areEqual('41002', results[0].postalCode);
        Assert.areEqual('Calle Torneo, 20, Sevilla, Andalucía, 41002', results[0].label);
    }

    @IsTest
    static void searchAddressErrors() {
        ServiceMock m = mock(1666.9);
        assertSearchError('  ', SolarGeocodingService.MSG_EMPTY);
        m.geoBody = '[]';
        assertSearchError('xyz', SolarGeocodingService.MSG_NOT_FOUND);
        m.geoStatus = 503;
        assertSearchError('xyz', SolarGeocodingService.MSG_SERVICE);
        m.geoStatus = 200;
        m.geoBody = 'no-json';
        assertSearchError('xyz', SolarGeocodingService.MSG_SERVICE);
        m.throwCallout = true;
        assertSearchError('xyz', SolarGeocodingService.MSG_SERVICE);
    }

    private static void assertSearchError(String query, String expected) {
        try {
            SolarCalculatorController.searchAddress(query);
            Assert.fail('Se esperaba un error');
        } catch (AuraHandledException e) {
            Assert.areEqual(expected, e.getMessage());
        }
    }

    @IsTest
    static void sevillaReferenceCase() {
        mock(1666.9);
        Test.startTest();
        SolarCalculatorService.CalculationResult r = calc(input(40, 4000));
        Test.stopTest();
        Assert.isTrue(r.viable);
        Assert.isTrue(r.fromPvgis);
        Assert.isTrue(r.panels >= 4 && r.panels <= 6, 'Paneles: ' + r.panels);
        Assert.isTrue(r.savings >= 350 && r.savings <= 650, 'Ahorro: ' + r.savings);
        Assert.isTrue(r.paybackYears >= 6 && r.paybackYears <= 10, 'Retorno: ' + r.paybackYears);
        Assert.areEqual(12, r.monthlyProduction.size());
        Assert.areEqual(0, r.warnings.size());
        Simulacion_Solar__c sim = [SELECT Name, Estado__c, Fuente_Datos__c, Numero_Paneles__c FROM Simulacion_Solar__c];
        Assert.areEqual(SolarCalculatorService.STATUS_SIMULATED, sim.Estado__c);
        Assert.areEqual('PVGIS', sim.Fuente_Datos__c);
        Assert.areEqual(r.simulationName, sim.Name);
        Assert.isTrue(sim.Name.startsWith('SIM-'));
    }

    @IsTest
    static void lowerIrradiationProducesLess() {
        SolarCalculatorService.CalculationInput i = input(40, 4000);
        SolarCalculatorService.validate(i);
        mock(1666.9);
        SolarPvgisService.YieldResult sevillaYield = SolarPvgisService.getYield(37.39, -5.99, 30, 0);
        mock(1283.3);
        SolarPvgisService.YieldResult corunaYield = SolarPvgisService.getYield(43.36, -8.41, 30, 0);
        Assert.isTrue(sevillaYield.fromPvgis && corunaYield.fromPvgis);
        SolarCalculatorService.CalculationResult sevilla = SolarCalculatorService.calculate(i, SolarConfig.get(), sevillaYield);
        SolarCalculatorService.CalculationResult coruna = SolarCalculatorService.calculate(i, SolarConfig.get(), corunaYield);
        Assert.isTrue(coruna.annualProduction / coruna.kwp < sevilla.annualProduction / sevilla.kwp);
    }

    @IsTest
    static void northOrientationWarns() {
        mock(900);
        SolarCalculatorService.CalculationInput i = input(40, 4000);
        i.orientation = 180;
        SolarCalculatorService.CalculationResult r = calc(i);
        Assert.isTrue(r.viable);
        Assert.isTrue(hasWarning(r, SolarCalculatorService.MSG_NORTH));
    }

    @IsTest
    static void surfaceLimitsInstallation() {
        mock(1666.9);
        SolarCalculatorService.CalculationResult r = calc(input(15, 8000));
        Assert.areEqual(5, r.panels);
        Assert.isTrue(hasWarning(r, SolarCalculatorService.MSG_LIMITED));
    }

    @IsTest
    static void smallSurfaceIsNotViable() {
        mock(1666.9);
        SolarCalculatorService.CalculationInput i = input(7.5, 4000);
        SolarCalculatorService.CalculationResult r = calc(i);
        Assert.isFalse(r.viable);
        Assert.isNull(r.panels);
        Assert.isTrue(hasWarning(r, SolarCalculatorService.MSG_SMALL));
        Assert.isTrue(hasWarning(r, 'La superficie marcada no permite instalar el mínimo de 4 paneles.'));
        Assert.areEqual(SolarCalculatorService.STATUS_NOT_VIABLE, [SELECT Estado__c FROM Simulacion_Solar__c].Estado__c);
        Assert.areEqual(false, calc(input(10, 4000)).viable);
    }

    @IsTest
    static void pvgisFailureUsesFallback() {
        ServiceMock m = mock(1666.9);
        m.pvgisStatus = 500;
        SolarCalculatorService.CalculationResult r = calc(input(40, 4000));
        Assert.isTrue(r.viable);
        Assert.isFalse(r.fromPvgis);
        Assert.areEqual('info', r.warnings[0].type);
        Assert.areEqual(SolarCalculatorService.MSG_PVGIS, r.warnings[0].message);
        m.throwCallout = true;
        SolarCalculatorService.CalculationInput flat = input(40, 4000);
        flat.tilt = 0;
        Assert.isFalse(calc(flat).fromPvgis);
    }

    @IsTest
    static void peopleModeFlatRoofAndSchedule() {
        mock(1500);
        SolarCalculatorService.CalculationInput i = input(60, null);
        i.knowsConsumption = false;
        i.people = 4;
        i.tilt = 0;
        i.orientation = 90;
        i.schedule = SolarCalculatorService.SCHEDULE_MORNING_NIGHT;
        SolarCalculatorService.CalculationResult r = calc(i);
        Assert.areEqual(4200, r.consumption);
        Simulacion_Solar__c sim = [SELECT Orientacion__c, Personas_Hogar__c, Inversion_Estimada__c, Potencia_kWp__c FROM Simulacion_Solar__c];
        Assert.areEqual(0, sim.Orientacion__c);
        Assert.areEqual(4, sim.Personas_Hogar__c);
        Assert.areEqual(1500 + sim.Potencia_kWp__c * 1000 + 300, sim.Inversion_Estimada__c);
    }

    @IsTest
    static void invalidInputsAreRejected() {
        mock(1666.9);
        List<SolarCalculatorService.CalculationInput> bad = new List<SolarCalculatorService.CalculationInput>();
        SolarCalculatorService.CalculationInput a = input(40, 4000);
        a.lat = null;
        bad.add(a);
        bad.add(input(0, 4000));
        SolarCalculatorService.CalculationInput c = input(40, 4000);
        c.tilt = 45;
        bad.add(c);
        SolarCalculatorService.CalculationInput d = input(40, 4000);
        d.orientation = 200;
        bad.add(d);
        bad.add(input(40, 100));
        for (SolarCalculatorService.CalculationInput i : bad) {
            try {
                calc(i);
                Assert.fail('Se esperaba un error');
            } catch (AuraHandledException e) {
                Assert.isNotNull(e.getMessage());
            }
        }
        try {
            SolarCalculatorController.calculate('{bad json');
            Assert.fail('Se esperaba un error');
        } catch (AuraHandledException e) {
            Assert.isTrue(e.getMessage().startsWith('Se ha producido un error inesperado'));
        }
    }

    @IsTest
    static void recalculationUpdatesUntilOpportunityExists() {
        mock(1666.9);
        SolarCalculatorService.CalculationResult first = calc(input(40, 4000));
        SolarCalculatorService.CalculationInput again = input(40, 5000);
        again.simulationId = first.simulationId;
        SolarCalculatorService.CalculationResult second = calc(again);
        Assert.areEqual(first.simulationId, second.simulationId);
        Assert.areEqual(1, [SELECT COUNT() FROM Simulacion_Solar__c]);

        Test.startTest();
        SolarCalculatorController.requestQuote(first.simulationId, quoteJson('lucia@example.com'));
        Test.stopTest();
        SolarCalculatorService.CalculationResult third = calc(again);
        Assert.areNotEqual(first.simulationId, third.simulationId);
        Assert.areEqual(2, [SELECT COUNT() FROM Simulacion_Solar__c]);
    }

    @IsTest
    static void requestQuoteCreatesCommercialRecords() {
        mock(1666.9);
        SolarCalculatorService.CalculationResult r = calc(input(40, 4000));
        Test.startTest();
        Id oppId = SolarCalculatorController.requestQuote(r.simulationId, quoteJson('lucia@example.com'));
        Test.stopTest();

        Opportunity opp = [
            SELECT Name, Amount, StageName, LeadSource, Type, CloseDate, Description, AccountId, Account.Name, Account.Type
            FROM Opportunity
            WHERE Id = :oppId
        ];
        Assert.areEqual('Autoconsumo 1,80 kWp – García Pérez – Sevilla', opp.Name);
        Assert.areEqual(r.investment, opp.Amount);
        Assert.areEqual('Prospecting', opp.StageName);
        Assert.areEqual('Web', opp.LeadSource);
        Assert.areEqual('New Customer', opp.Type);
        Assert.areEqual(Date.today().addDays(30), opp.CloseDate);
        Assert.isTrue(opp.Description.contains('Acepta comunicaciones comerciales: Sí'));
        Assert.isTrue(opp.Description.contains(r.simulationName));
        Assert.areEqual('Lucía García Pérez', opp.Account.Name);
        Assert.areEqual('Prospect', opp.Account.Type);

        Contact con = [SELECT Phone, LeadSource, MailingCity, AccountId FROM Contact];
        Assert.areEqual('+34600123456', con.Phone);
        Assert.areEqual('Sevilla', con.MailingCity);
        OpportunityContactRole ocr = [SELECT Role, IsPrimary, ContactId FROM OpportunityContactRole WHERE OpportunityId = :oppId];
        Assert.areEqual('Decision Maker', ocr.Role);
        Assert.isTrue(ocr.IsPrimary);

        Simulacion_Solar__c sim = [SELECT Estado__c, Oportunidad__c, Cuenta__c, Contacto__c FROM Simulacion_Solar__c];
        Assert.areEqual(SolarCalculatorService.STATUS_QUOTE, sim.Estado__c);
        Assert.areEqual(oppId, sim.Oportunidad__c);
        Assert.areEqual(con.AccountId, sim.Cuenta__c);
        Assert.areEqual(con.Id, sim.Contacto__c);

        try {
            SolarCalculatorController.requestQuote(r.simulationId, quoteJson('lucia@example.com'));
            Assert.fail('Se esperaba un error');
        } catch (AuraHandledException e) {
            Assert.areEqual(SolarQuoteService.MSG_ALREADY, e.getMessage());
        }
    }

    @IsTest
    static void secondQuoteReusesAccountAndContact() {
        mock(1666.9);
        Id sim1 = calc(input(40, 4000)).simulationId;
        Id sim2 = calc(input(30, 3000)).simulationId;
        Test.startTest();
        SolarCalculatorController.requestQuote(sim1, quoteJson('lucia@example.com'));
        SolarCalculatorController.requestQuote(sim2, quoteJson('LUCIA@EXAMPLE.COM'));
        Test.stopTest();
        Assert.areEqual(1, [SELECT COUNT() FROM Account]);
        Assert.areEqual(1, [SELECT COUNT() FROM Contact]);
        Assert.areEqual(2, [SELECT COUNT() FROM Opportunity]);
    }

    @IsTest
    static void quoteValidationAndNotViable() {
        mock(1666.9);
        Id viableId = calc(input(40, 4000)).simulationId;
        Map<String, String> cases = new Map<String, String>{
            '{"firstName":"","lastName":"X","email":"a@b.es","phone":"600000000","privacyAccepted":true}' => 'Nombre y apellidos son obligatorios.',
            '{"firstName":"A","lastName":"X","email":"no-email","phone":"600000000","privacyAccepted":true}' => 'Introduce un email válido',
            '{"firstName":"A","lastName":"X","email":"a@b.es","phone":"500000000","privacyAccepted":true}' => SolarQuoteService.MSG_PHONE,
            '{"firstName":"A","lastName":"X","email":"a@b.es","phone":"60000000","privacyAccepted":true}' => SolarQuoteService.MSG_PHONE,
            '{"firstName":"A","lastName":"X","email":"a@b.es","phone":"912 345 678","privacyAccepted":false}' => SolarQuoteService.MSG_PRIVACY
        };
        for (String json : cases.keySet()) {
            try {
                SolarCalculatorController.requestQuote(viableId, json);
                Assert.fail('Se esperaba un error');
            } catch (AuraHandledException e) {
                Assert.areEqual(cases.get(json), e.getMessage());
            }
        }
        Id notViableId = calc(input(10, 4000)).simulationId;
        try {
            SolarCalculatorController.requestQuote(notViableId, quoteJson('x@example.com'));
            Assert.fail('Se esperaba un error');
        } catch (AuraHandledException e) {
            Assert.areEqual('La simulación no es viable.', e.getMessage());
        }
        Assert.areEqual(0, [SELECT COUNT() FROM Opportunity]);
    }

    @IsTest
    static void configurationDrivesResult() {
        mock(1666.9);
        SolarCalculatorService.CalculationResult base = calc(input(40, 4000));
        SolarConfig.testRecord = new Calculadora_Solar_Config__mdt(Precio_Energia__c = 0.30, Etapa_Oportunidad__c = 'Qualification', Dias_Cierre__c = 15);
        SolarConfig.reset();
        SolarCalculatorService.CalculationResult expensive = calc(input(40, 4000));
        Assert.isTrue(expensive.savings > base.savings);

        Id oppId = SolarCalculatorController.requestQuote(expensive.simulationId, quoteJson('cfg@example.com'));
        Opportunity opp = [SELECT StageName, CloseDate FROM Opportunity WHERE Id = :oppId];
        Assert.areEqual('Qualification', opp.StageName);
        Assert.areEqual(Date.today().addDays(15), opp.CloseDate);

        SolarCalculatorController.UiConfig ui = SolarCalculatorController.getUiConfig();
        Assert.areEqual(3500, ui.consumptionByPeople.get(3));
        Assert.areEqual(4, ui.minPanels);
    }

    @IsTest
    static void everyScheduleUsesItsSelfConsumptionRate() {
        SolarPvgisService.YieldResult y = SolarPvgisService.fallback(37.4, 30, 0);
        Map<String, Decimal> selfConsumed = new Map<String, Decimal>();
        for (String schedule : SolarConfig.get().selfPctBySchedule.keySet()) {
            SolarCalculatorService.CalculationInput i = input(40, 4000);
            i.schedule = schedule;
            SolarCalculatorService.validate(i);
            Assert.areEqual(schedule, i.schedule);
            selfConsumed.put(schedule, SolarCalculatorService.calculate(i, SolarConfig.get(), y).selfConsumed);
        }
        Assert.areEqual(5, selfConsumed.size());
        Assert.isTrue(selfConsumed.get(SolarCalculatorService.SCHEDULE_ALL_DAY) > selfConsumed.get(SolarCalculatorService.SCHEDULE_MORNINGS));
        Assert.isTrue(selfConsumed.get(SolarCalculatorService.SCHEDULE_MORNINGS) > selfConsumed.get(SolarCalculatorService.SCHEDULE_AFTERNOONS));
        Assert.isTrue(selfConsumed.get(SolarCalculatorService.SCHEDULE_AFTERNOONS) > selfConsumed.get(SolarCalculatorService.SCHEDULE_AFTERNOON_NIGHT));

        SolarCalculatorService.CalculationInput unknown = input(40, 4000);
        unknown.schedule = 'Nunca';
        SolarCalculatorService.validate(unknown);
        Assert.areEqual(SolarCalculatorService.SCHEDULE_ALL_DAY, unknown.schedule);
    }

    @IsTest
    static void spanishNumberFormat() {
        Assert.areEqual('1.234.567,89', SolarQuoteService.formatEs(1234567.891, 2));
        Assert.areEqual('4.000', SolarQuoteService.formatEs(4000, 0));
        Assert.areEqual('-12,5', SolarQuoteService.formatEs(-12.5, 1));
        Assert.areEqual('-', SolarQuoteService.formatEs(null, 0));
    }

    @IsTest
    static void fallbackYieldDecreasesWithLatitudeAndOrientation() {
        SolarPvgisService.YieldResult south = SolarPvgisService.fallback(37.4, 30, 0);
        SolarPvgisService.YieldResult north = SolarPvgisService.fallback(37.4, 30, 180);
        SolarPvgisService.YieldResult coruna = SolarPvgisService.fallback(43.4, 30, 0);
        Assert.isTrue(north.annualPerKwp < south.annualPerKwp);
        Assert.isTrue(coruna.annualPerKwp < south.annualPerKwp);
        Assert.areEqual(12, south.monthlyPerKwp.size());
    }

    private static String quoteJsonMarketing(String email, Boolean marketing) {
        SolarQuoteService.QuoteRequest q = (SolarQuoteService.QuoteRequest) JSON.deserialize(
            quoteJson(email),
            SolarQuoteService.QuoteRequest.class
        );
        q.marketingAccepted = marketing;
        q.marketingAcceptedAt = null;
        return JSON.serialize(q);
    }

    @IsTest
    static void quoteWithMarketingAndNoClientDateStampsServerDate() {
        mock(1666.9);
        SolarCalculatorService.CalculationResult r = calc(input(40, 4000));
        Test.startTest();
        Id oppId = SolarCalculatorController.requestQuote(r.simulationId, quoteJsonMarketing('dr6@example.com', true));
        Test.stopTest();

        Assert.isNotNull(oppId, 'Sin marketingAcceptedAt la solicitud debe crear la oportunidad en vez de fallar');
        Simulacion_Solar__c sim = [SELECT Estado__c, Oportunidad__c, Contacto__c FROM Simulacion_Solar__c WHERE Id = :r.simulationId];
        Assert.areEqual(SolarCalculatorService.STATUS_QUOTE, sim.Estado__c, 'La simulación debe pasar a presupuesto solicitado');
        Assert.areEqual(oppId, sim.Oportunidad__c, 'La simulación debe quedar enlazada a la oportunidad');
        String description = [SELECT Description FROM Contact WHERE Id = :sim.Contacto__c].Description;
        Assert.isNotNull(description, 'El contacto debe guardar la prueba del consentimiento');
        Assert.isTrue(
            description.startsWith('Consentimiento comercial aceptado el'),
            'La descripción debe empezar por el texto de consentimiento: ' + description
        );
        Assert.isTrue(
            description.endsWith('(Calculadora Solar)'),
            'La descripción debe acabar con el origen del consentimiento: ' + description
        );
    }

    @IsTest
    static void quoteIgnoresClientConsentDate() {
        mock(1666.9);
        SolarCalculatorService.CalculationResult r = calc(input(40, 4000));
        Map<String, Object> body = (Map<String, Object>) JSON.deserializeUntyped(quoteJsonMarketing('dr6b@example.com', true));
        body.put('marketingAcceptedAt', '2001-01-01T00:00:00.000Z');
        Test.startTest();
        SolarCalculatorController.requestQuote(r.simulationId, JSON.serialize(body));
        Test.stopTest();

        String description = [SELECT Description FROM Contact WHERE Email = 'dr6b@example.com'].Description;
        Assert.isFalse(description.contains('01/01/2001'), 'La fecha enviada por el cliente no debe usarse: ' + description);
        Assert.isTrue(
            description.contains(Datetime.now().format('dd/MM/yyyy')),
            'La fecha del consentimiento debe ser la del servidor: ' + description
        );
    }

    @IsTest
    static void quoteWithoutMarketingCreatesOpportunityWithoutConsentText() {
        mock(1666.9);
        SolarCalculatorService.CalculationResult r = calc(input(40, 4000));
        Test.startTest();
        Id oppId = SolarCalculatorController.requestQuote(r.simulationId, quoteJsonMarketing('dr6c@example.com', false));
        Test.stopTest();

        Opportunity opp = [SELECT Description FROM Opportunity WHERE Id = :oppId];
        Assert.isTrue(opp.Description.contains('Acepta comunicaciones comerciales: No'), 'La oportunidad debe reflejar que no hay consentimiento');
        String description = [SELECT Description FROM Contact WHERE Email = 'dr6c@example.com'].Description;
        Assert.isTrue(
            String.isBlank(description) || !description.contains('Consentimiento comercial'),
            'Sin consentimiento el contacto no debe llevar el texto de consentimiento'
        );
        Assert.areEqual(
            SolarCalculatorService.STATUS_QUOTE,
            [SELECT Estado__c FROM Simulacion_Solar__c WHERE Id = :r.simulationId].Estado__c,
            'La simulación debe pasar a presupuesto solicitado'
        );
    }
}
