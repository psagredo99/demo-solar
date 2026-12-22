/**
 * Solicitud de presupuesto: Cuenta, Contacto, Oportunidad y rol de contacto
 * en una única operación (RN-23 a RN-27).
 */
public with sharing class SolarQuoteService {
    public static final String MSG_PHONE = 'Introduce un teléfono español válido';
    public static final String MSG_PRIVACY = 'Debes aceptar la política de privacidad';
    public static final String MSG_ALREADY = 'Ya se ha solicitado presupuesto para esta simulación.';
    private static final Pattern EMAIL_PATTERN = Pattern.compile('^[A-Za-z0-9._%+\\-]+@[A-Za-z0-9.\\-]+\\.[A-Za-z]{2,}$');
    private static final Pattern PHONE_PATTERN = Pattern.compile('^(\\+34)?[6789][0-9]{8}$');

    public class QuoteRequest {
        public String firstName;
        public String lastName;
        public String email;
        public String phone;
        public Boolean privacyAccepted;
        public Boolean marketingAccepted;
        /**
         * Obsoleta: se mantiene solo por compatibilidad de deserialización y no se usa.
         * La fecha del consentimiento la fija el servidor en requestQuote (DR-0006).
         */
        public Datetime marketingAcceptedAt;
    }

    /**
     * Registra la solicitud de presupuesto de una simulación. Si el cliente acepta comunicaciones
     * comerciales, la fecha del consentimiento es siempre la del servidor.
     * @param simulationId Id de la simulación
     * @param req datos de contacto y consentimientos del cliente
     * @return Id de la oportunidad creada
     */
    public static Id requestQuote(Id simulationId, QuoteRequest req) {
        validate(req);
        Simulacion_Solar__c sim = loadSimulation(simulationId);
        SolarConfig cfg = SolarConfig.get();
        Database.DMLOptions dml = new Database.DMLOptions();
        dml.DuplicateRuleHeader.allowSave = true;

        Savepoint sp = Database.setSavepoint();
        try {
            Contact contact = findContact(req.email);
            if (contact == null) {
                Account acc = new Account(
                    Name = (req.firstName + ' ' + req.lastName).left(255),
                    Type = 'Prospect',
                    AccountSource = 'Web',
                    BillingStreet = streetOf(sim),
                    BillingPostalCode = sim.Codigo_Postal__c,
                    BillingCity = sim.Municipio__c
                );
                setRegion(acc, 'Billing', sim.Provincia__c);
                insertRecord(acc, dml);
                contact = new Contact(
                    AccountId = acc.Id,
                    FirstName = req.firstName,
                    LastName = req.lastName,
                    Email = req.email,
                    Phone = req.phone,
                    LeadSource = 'Web',
                    MailingStreet = acc.BillingStreet,
                    MailingPostalCode = acc.BillingPostalCode,
                    MailingCity = acc.BillingCity
                );
                setRegion(contact, 'Mailing', sim.Provincia__c);
                insertRecord(contact, dml);
            }
            if (req.marketingAccepted == true) {
                // Prueba del consentimiento comercial: fecha y hora del servidor, no la del cliente (DR-0006)
                contact.Description = 'Consentimiento comercial aceptado el ' +
                    Datetime.now().format('dd/MM/yyyy HH:mm') + ' (Calculadora Solar)';
                Database.update(contact, AccessLevel.USER_MODE);
            }

            Opportunity opp = new Opportunity(
                Name = opportunityName(sim, req.lastName),
                AccountId = contact.AccountId,
                StageName = cfg.opportunityStage,
                CloseDate = Date.today().addDays(cfg.closeDays),
                Amount = sim.Inversion_Estimada__c,
                LeadSource = 'Web',
                Type = 'New Customer',
                Description = description(sim, req.marketingAccepted == true)
            );
            insertRecord(opp, dml);
            insertRecord(
                new OpportunityContactRole(OpportunityId = opp.Id, ContactId = contact.Id, Role = 'Decision Maker', IsPrimary = true),
                dml
            );

            sim.Oportunidad__c = opp.Id;
            sim.Cuenta__c = contact.AccountId;
            sim.Contacto__c = contact.Id;
            sim.Estado__c = SolarCalculatorService.STATUS_QUOTE;
            Database.update(sim, AccessLevel.USER_MODE);
            return opp.Id;
        } catch (DmlException e) {
            Database.rollback(sp);
            throw new SolarException('No se ha podido registrar la solicitud: ' + e.getDmlMessage(0));
        } catch (Exception e) {
            Database.rollback(sp);
            throw e;
        }
    }

    @TestVisible
    private static void validate(QuoteRequest req) {
        if (req == null || String.isBlank(req.firstName) || String.isBlank(req.lastName)) {
            throw new SolarException('Nombre y apellidos son obligatorios.');
        }
        req.firstName = req.firstName.trim().left(40);
        req.lastName = req.lastName.trim().left(80);
        req.email = req.email?.trim();
        if (String.isBlank(req.email) || req.email.length() > 80 || !EMAIL_PATTERN.matcher(req.email).matches()) {
            throw new SolarException('Introduce un email válido');
        }
        req.phone = req.phone?.deleteWhitespace();
        if (String.isBlank(req.phone) || !PHONE_PATTERN.matcher(req.phone).matches()) {
            throw new SolarException(MSG_PHONE);
        }
        if (req.privacyAccepted != true) {
            throw new SolarException(MSG_PRIVACY);
        }
    }

    private static Simulacion_Solar__c loadSimulation(Id simulationId) {
        List<Simulacion_Solar__c> sims = [
            SELECT Id, Name, Estado__c, Oportunidad__c, Direccion__c, Calle__c, Numero__c, Codigo_Postal__c,
                Municipio__c, Provincia__c, Superficie_m2__c, Inclinacion__c, Orientacion__c, Consumo_Anual_kWh__c,
                Numero_Paneles__c, Potencia_kWp__c, Produccion_Anual_kWh__c, Ahorro_Anual__c, Retorno_Anos__c,
                Inversion_Estimada__c
            FROM Simulacion_Solar__c
            WHERE Id = :simulationId
            WITH USER_MODE
            LIMIT 1
            FOR UPDATE
        ];
        if (sims.isEmpty()) {
            throw new SolarException('No se ha encontrado la simulación.');
        }
        if (sims[0].Oportunidad__c != null) {
            throw new SolarException(MSG_ALREADY);
        }
        if (sims[0].Estado__c == SolarCalculatorService.STATUS_NOT_VIABLE) {
            throw new SolarException('La simulación no es viable.');
        }
        return sims[0];
    }

    private static Contact findContact(String email) {
        List<Contact> contacts = [
            SELECT Id, AccountId
            FROM Contact
            WHERE Email = :email AND AccountId != NULL
            WITH USER_MODE
            ORDER BY CreatedDate
            LIMIT 1
        ];
        return contacts.isEmpty() ? null : contacts[0];
    }

    private static void insertRecord(SObject rec, Database.DMLOptions dml) {
        Database.SaveResult sr = Database.insert(rec, dml, AccessLevel.USER_MODE);
        if (!sr.isSuccess()) {
            throw new SolarException('No se ha podido registrar la solicitud: ' + sr.getErrors()[0].getMessage());
        }
    }

    /**
     * Con las listas de selección de estado y país activas no se admite texto libre:
     * se informa el código de país y la provincia queda fuera de la dirección.
     */
    private static void setRegion(SObject rec, String prefix, String province) {
        Map<String, Schema.SObjectField> fields = rec.getSObjectType().getDescribe().fields.getMap();
        if (fields.containsKey(prefix + 'CountryCode')) {
            rec.put(prefix + 'CountryCode', 'ES');
        } else {
            rec.put(prefix + 'Country', 'España');
            rec.put(prefix + 'State', province);
        }
    }

    private static String streetOf(Simulacion_Solar__c sim) {
        if (String.isBlank(sim.Calle__c)) {
            return sim.Direccion__c;
        }
        return String.isBlank(sim.Numero__c) ? sim.Calle__c : sim.Calle__c + ', ' + sim.Numero__c;
    }

    @TestVisible
    private static String opportunityName(Simulacion_Solar__c sim, String lastName) {
        String name = 'Autoconsumo ' + formatEs(sim.Potencia_kWp__c, 2) + ' kWp – ' + lastName;
        if (String.isNotBlank(sim.Municipio__c)) {
            name += ' – ' + sim.Municipio__c;
        }
        return name.left(120);
    }

    private static String description(Simulacion_Solar__c sim, Boolean marketing) {
        return String.join(
            new List<String>{
                'Simulación: ' + sim.Name,
                'Dirección: ' + sim.Direccion__c,
                'Superficie: ' + formatEs(sim.Superficie_m2__c, 1) + ' m²',
                'Inclinación: ' + formatEs(sim.Inclinacion__c, 0) + 'º',
                'Orientación: ' + formatEs(sim.Orientacion__c, 0) + 'º',
                'Consumo: ' + formatEs(sim.Consumo_Anual_kWh__c, 0) + ' kWh/año',
                'Paneles: ' + formatEs(sim.Numero_Paneles__c, 0),
                'Potencia: ' + formatEs(sim.Potencia_kWp__c, 2) + ' kWp',
                'Producción: ' + formatEs(sim.Produccion_Anual_kWh__c, 0) + ' kWh/año',
                'Ahorro: ' + formatEs(sim.Ahorro_Anual__c, 0) + ' €/año',
                'Retorno: ' + formatEs(sim.Retorno_Anos__c, 1) + ' años',
                'Acepta comunicaciones comerciales: ' + (marketing ? 'Sí' : 'No')
            },
            '\n'
        );
    }

    /** Formato español independiente del locale del usuario: punto de miles y coma decimal. */
    @TestVisible
    private static String formatEs(Decimal value, Integer scale) {
        if (value == null) {
            return '-';
        }
        String plain = value.setScale(scale, System.RoundingMode.HALF_UP).abs().toPlainString();
        String intPart = plain.substringBefore('.');
        String decPart = plain.contains('.') ? plain.substringAfter('.') : '';
        String grouped = '';
        while (intPart.length() > 3) {
            grouped = '.' + intPart.right(3) + grouped;
            intPart = intPart.left(intPart.length() - 3);
        }
        grouped = intPart + grouped;
        return (value < 0 ? '-' : '') + grouped + (scale > 0 ? ',' + decPart : '');
    }
}