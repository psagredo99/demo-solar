import { LightningElement, wire } from 'lwc';
import { loadScript, loadStyle } from 'lightning/platformResourceLoader';
import { NavigationMixin } from 'lightning/navigation';
import LightningConfirm from 'lightning/confirm';
import LEAFLET from '@salesforce/resourceUrl/leaflet';
import searchAddress from '@salesforce/apex/SolarCalculatorController.searchAddress';
import calculate from '@salesforce/apex/SolarCalculatorController.calculate';
import requestQuote from '@salesforce/apex/SolarCalculatorController.requestQuote';
import getUiConfig from '@salesforce/apex/SolarCalculatorController.getUiConfig';
import {
    geodesicArea,
    centroid,
    azimuthOf,
    headingLabel,
    isUnfavourable,
    formatNumber,
    normalizePhone,
    isValidSpanishPhone
} from 'c/solarUtils';

const TILE_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const ATTRIBUTION =
    'Imágenes © Esri, Maxar, Earthstar Geographics · Direcciones © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · Producción © PVGIS (Comisión Europea, JRC)';
const SPAIN_VIEW = { center: [40.2, -3.7], zoom: 6 };
const ORANGE = '#E57200';
const MAX_POINTS = 20;
const MIN_POINTS = 3;
const SMALL_SURFACE = 8;
const SEARCH_COOLDOWN_MS = 1000;
const STEP_LABELS = ['Dirección', 'Superficie', 'Orientación', 'Consumo'];
const MONTHS = ['E', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const ALL_DAY = 'Todo el día';
const SCHEDULES = [
    { value: ALL_DAY, label: 'Todo el día' },
    { value: 'Mañana y noche', label: 'Mañanas y noches' },
    { value: 'Tardes y noches', label: 'Tardes y noches' },
    { value: 'Solo mañanas', label: 'Solo mañanas' },
    { value: 'Solo tardes', label: 'Solo tardes' }
];
const DEFAULT_CONSUMPTION = { 2: 2700, 3: 3500, 4: 4200, 5: 5000 };

const TILTS = [
    { value: 0, label: 'Cubierta plana', degrees: '0º' },
    { value: 30, label: 'Teja árabe u hormigón', degrees: '30º' },
    { value: 60, label: 'Pizarra', degrees: '60º' },
    { value: 90, label: 'Pared', degrees: '90º' }
];

function roofPath(tilt) {
    if (tilt === 0) {
        return 'M10 40 L70 40 L70 58 L10 58 Z M14 40 L30 30 M38 40 L54 30';
    }
    if (tilt === 90) {
        return 'M10 58 L10 12 L22 12 L22 58 Z M30 58 L70 58';
    }
    const rise = Math.round(30 * Math.tan((tilt * Math.PI) / 180) * 0.6);
    const top = Math.max(6, 40 - rise);
    return `M10 40 L40 ${top} L70 40 M14 40 L14 58 L66 58 L66 40`;
}

export default class SolarCalculator extends NavigationMixin(LightningElement) {
    step = 1;
    showResult = false;

    query = '';
    searching = false;
    cooldown = false;
    searchError;
    results = [];
    selectedAddress;
    editingAddress = false;
    searchCache = new Map();

    points = [];
    area = 0;
    pointsMessage;

    tilt = 30;
    orientation = 0;

    knowsConsumption = true;
    annualConsumption;
    people = 3;
    schedule = ALL_DAY;

    calculating = false;
    calcError;
    result;
    simulationId;
    opportunityId;
    quoteSuccess = false;

    showQuote = false;
    sendingQuote = false;
    quoteError;
    quote = { firstName: '', lastName: '', email: '', phone: '', privacy: false, marketing: false };

    consumptionByPeople = DEFAULT_CONSUMPTION;
    minPanels = 4;

    map;
    leafletLoaded = false;
    roofLayers = {};

    @wire(getUiConfig)
    wiredConfig({ data }) {
        if (data) {
            this.consumptionByPeople = { ...DEFAULT_CONSUMPTION, ...data.consumptionByPeople };
            this.minPanels = data.minPanels;
        }
    }

    // ---------- Ciclo de vida y mapa ----------

    renderedCallback() {
        if (this.leafletLoaded) {
            return;
        }
        this.leafletLoaded = true;
        Promise.all([loadScript(this, LEAFLET + '/leaflet.js'), loadStyle(this, LEAFLET + '/leaflet.css')])
            .then(() => this.initMap())
            .catch(() => {
                this.calcError = 'No se ha podido cargar el mapa.';
            });
    }

    disconnectedCallback() {
        if (this.map) {
            this.map.remove();
            this.map = null;
        }
    }

    initMap() {
        const L = window.L;
        const container = this.template.querySelector('.map');
        this.map = L.map(container, { zoomControl: false, maxZoom: 21 }).setView(SPAIN_VIEW.center, SPAIN_VIEW.zoom);
        L.control.zoom({ position: 'topright', zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(this.map);
        L.tileLayer(TILE_URL, { maxNativeZoom: 19, maxZoom: 21, attribution: ATTRIBUTION }).addTo(this.map);
        this.map.on('click', (event) => this.handleMapClick(event));
        // eslint-disable-next-line @lwc/lwc/no-async-operation
        setTimeout(() => this.map && this.map.invalidateSize(), 0);
        this.syncMap();
    }

    handleMapClick(event) {
        if (this.step !== 2 || this.showResult) {
            return;
        }
        if (this.points.length >= MAX_POINTS) {
            this.pointsMessage = 'Máximo 20 puntos';
            return;
        }
        this.setPoints([...this.points, { lat: event.latlng.lat, lng: event.latlng.lng }]);
    }

    setPoints(points) {
        this.points = points;
        this.area = geodesicArea(points);
        this.pointsMessage = points.length >= MAX_POINTS ? 'Máximo 20 puntos' : undefined;
        this.syncMap(true);
    }

    get editingRoof() {
        return this.step === 2 && !this.showResult;
    }

    /** Sincroniza las capas del mapa con el estado del asistente. */
    syncMap(rebuildVertices = false) {
        const L = window.L;
        if (!this.map || !L) {
            return;
        }
        const layers = this.roofLayers;
        this.map.getContainer().style.cursor = this.editingRoof ? 'crosshair' : '';

        if (this.selectedAddress) {
            const pos = [this.selectedAddress.lat, this.selectedAddress.lon];
            if (!layers.address) {
                layers.address = L.circleMarker(pos, {
                    radius: 7,
                    color: '#ffffff',
                    weight: 2,
                    fillColor: '#004571',
                    fillOpacity: 1,
                    interactive: false
                }).addTo(this.map);
            } else {
                layers.address.setLatLng(pos);
            }
        } else if (layers.address) {
            layers.address.remove();
            layers.address = null;
        }

        const latLngs = this.points.map((p) => [p.lat, p.lng]);
        if (!layers.shape) {
            layers.shape = L.polygon([], {
                color: '#ffffff',
                weight: 2,
                fillColor: ORANGE,
                fillOpacity: 0.45,
                interactive: false
            }).addTo(this.map);
        }
        layers.shape.setLatLngs(latLngs.length >= 2 ? latLngs : []);
        layers.shape.setStyle({ fillOpacity: latLngs.length >= MIN_POINTS ? 0.45 : 0 });

        if (rebuildVertices || !layers.vertices || layers.vertices.length !== latLngs.length) {
            (layers.vertices || []).forEach((m) => m.remove());
            layers.vertices = latLngs.map((pos, index) => this.createVertex(pos, index));
        }
        layers.vertices.forEach((m) => {
            if (this.editingRoof) {
                m.dragging.enable();
            } else {
                m.dragging.disable();
            }
            m.setOpacity(this.editingRoof ? 1 : 0);
        });

        const showCompass = this.points.length >= MIN_POINTS && (this.step >= 3 || this.showResult);
        if (showCompass) {
            const c = centroid(this.points);
            const icon = L.divIcon({
                className: 'solar-compass',
                html: this.compassHtml(),
                iconSize: [72, 72],
                iconAnchor: [36, 36]
            });
            if (!layers.compass) {
                layers.compass = L.marker([c.lat, c.lng], { icon, interactive: false, keyboard: false }).addTo(this.map);
            } else {
                layers.compass.setLatLng([c.lat, c.lng]);
                layers.compass.setIcon(icon);
            }
        } else if (layers.compass) {
            layers.compass.remove();
            layers.compass = null;
        }
    }

    createVertex(pos, index) {
        const L = window.L;
        const marker = L.marker(pos, {
            draggable: true,
            keyboard: false,
            icon: L.divIcon({
                className: 'solar-vertex',
                html: `<span style="display:block;width:14px;height:14px;border-radius:50%;background:#fff;border:3px solid ${ORANGE};box-shadow:0 0 3px rgba(0,0,0,.6);box-sizing:border-box"></span>`,
                iconSize: [14, 14],
                iconAnchor: [7, 7]
            })
        }).addTo(this.map);
        marker.on('drag', (event) => {
            const latLngs = this.roofLayers.shape.getLatLngs()[0];
            latLngs[index] = event.target.getLatLng();
            this.roofLayers.shape.setLatLngs(latLngs);
        });
        marker.on('dragend', (event) => {
            const ll = event.target.getLatLng();
            const points = [...this.points];
            points[index] = { lat: ll.lat, lng: ll.lng };
            this.points = points;
            this.area = geodesicArea(points);
        });
        return marker;
    }

    compassHtml() {
        const rotation = this.isFlat ? 180 : azimuthOf(this.orientation);
        return `<div style="position:relative;width:72px;height:72px;border-radius:50%;background:rgba(0,69,113,.55);border:2px solid #fff;box-sizing:border-box;font:700 11px/1 sans-serif;color:#fff">
            <span style="position:absolute;top:3px;left:0;right:0;text-align:center">N</span>
            <svg viewBox="0 0 72 72" width="68" height="68" style="position:absolute;top:0;left:0;transform:rotate(${rotation}deg)" aria-hidden="true">
                <path d="M34 50 L34 22 L28 22 L36 10 L44 22 L38 22 L38 50 Z" fill="${ORANGE}" stroke="#fff" stroke-width="1.5"/>
            </svg></div>`;
    }

    // ---------- Indicador de pasos y navegación ----------

    get showWizard() {
        return !this.showResult;
    }

    get panelClass() {
        return this.showResult ? 'panel panel_result' : 'panel';
    }

    get stepItems() {
        return STEP_LABELS.map((label, i) => {
            const value = i + 1;
            const completed = this.showResult || value < this.step;
            const current = !this.showResult && value === this.step;
            let className = 'step';
            if (completed) className += ' step_done';
            if (current) className += ' step_current';
            return {
                value,
                label,
                className,
                disabled: !completed,
                ariaCurrent: current ? 'step' : undefined,
                assistive: completed ? 'completado' : current ? 'paso actual' : 'pendiente'
            };
        });
    }

    get isStep1() {
        return this.step === 1;
    }
    get isStep2() {
        return this.step === 2;
    }
    get isStep3() {
        return this.step === 3;
    }
    get isStep4() {
        return this.step === 4;
    }
    get showBack() {
        return this.step > 1;
    }
    get continueLabel() {
        return this.step === 4 ? 'Calcular' : 'Continuar';
    }

    get stepValid() {
        switch (this.step) {
            case 1:
                return !!this.selectedAddress;
            case 2:
                return this.points.length >= MIN_POINTS;
            case 3:
                return true;
            default:
                return this.consumptionValid;
        }
    }

    get continueDisabled() {
        return !this.stepValid || this.calculating;
    }

    goToStep(step) {
        this.step = step;
        this.showResult = false;
        this.calcError = undefined;
        this.syncMap();
    }

    handleStepClick(event) {
        const step = Number(event.currentTarget.dataset.step);
        if (this.showResult || step < this.step) {
            this.goToStep(step);
        }
    }

    handleBack() {
        if (this.step > 1) {
            this.goToStep(this.step - 1);
        }
    }

    handleContinue() {
        if (!this.stepValid) {
            return;
        }
        if (this.step === 4) {
            this.runCalculation();
        } else {
            this.goToStep(this.step + 1);
        }
    }

    // ---------- Paso 1 · Dirección ----------

    get showSearch() {
        return !this.selectedAddress || this.editingAddress;
    }

    get searchDisabled() {
        return this.searching || this.cooldown;
    }

    get searchLabel() {
        return this.searching ? 'Buscando…' : 'Buscar';
    }

    get hasResults() {
        return this.results.length > 0;
    }

    handleQueryChange(event) {
        this.query = event.target.value;
        this.searchError = undefined;
    }

    handleQueryKeyUp(event) {
        if (event.key === 'Enter') {
            this.handleSearch();
        }
    }

    handleSearch() {
        if (this.searchDisabled) {
            return;
        }
        const input = this.template.querySelector('.query-input');
        const query = (this.query || '').trim();
        this.results = [];
        if (!query) {
            this.searchError = 'Introduce una dirección';
            if (input) input.reportValidity();
            return;
        }
        if (this.searchCache.has(query)) {
            this.results = this.searchCache.get(query);
            return;
        }
        this.searching = true;
        this.searchError = undefined;
        searchAddress({ query })
            .then((results) => {
                const list = results.map((r, index) => ({ ...r, key: `r${index}`, index }));
                this.searchCache.set(query, list);
                this.results = list;
            })
            .catch((error) => {
                this.searchError = this.errorMessage(error);
            })
            .finally(() => {
                this.searching = false;
                this.cooldown = true;
                // eslint-disable-next-line @lwc/lwc/no-async-operation
                setTimeout(() => {
                    this.cooldown = false;
                }, SEARCH_COOLDOWN_MS);
            });
    }

    handleSelectResult(event) {
        const chosen = this.results[Number(event.currentTarget.dataset.index)];
        const changed =
            !this.selectedAddress || this.selectedAddress.lat !== chosen.lat || this.selectedAddress.lon !== chosen.lon;
        this.selectedAddress = chosen;
        this.results = [];
        this.editingAddress = false;
        if (changed) {
            this.points = [];
            this.area = 0;
            this.pointsMessage = undefined;
        }
        if (this.map) {
            this.map.setView([chosen.lat, chosen.lon], 19);
        }
        this.syncMap(true);
    }

    handleChangeAddress() {
        this.editingAddress = true;
        this.results = [];
    }

    handleCancelChangeAddress() {
        this.editingAddress = false;
        this.results = [];
        this.searchError = undefined;
    }

    // ---------- Paso 2 · Superficie ----------

    get areaLabel() {
        return formatNumber(this.area, 1);
    }

    get roofHint() {
        if (this.pointsMessage) {
            return this.pointsMessage;
        }
        return this.points.length < MIN_POINTS ? 'Necesitas al menos 3 puntos' : undefined;
    }

    get showSmallSurface() {
        return this.points.length >= MIN_POINTS && this.area < SMALL_SURFACE;
    }

    get noPoints() {
        return this.points.length === 0;
    }

    handleUndoPoint() {
        this.setPoints(this.points.slice(0, -1));
    }

    handleClearPoints() {
        this.setPoints([]);
    }

    // ---------- Paso 3 · Inclinación y orientación ----------

    get tiltCards() {
        return TILTS.map((t) => ({
            ...t,
            key: `tilt${t.value}`,
            path: roofPath(t.value),
            pressed: String(this.tilt === t.value),
            className: this.tilt === t.value ? 'card card_selected' : 'card'
        }));
    }

    get isFlat() {
        return this.tilt === 0;
    }

    get headingName() {
        return this.isFlat ? 'Sur' : headingLabel(this.orientation);
    }

    get orientationDegrees() {
        return `${this.isFlat ? 0 : this.orientation}º`;
    }

    get unfavourable() {
        return isUnfavourable(this.tilt, this.orientation);
    }

    get miniArrowStyle() {
        return `transform: rotate(${this.isFlat ? 180 : azimuthOf(this.orientation)}deg)`;
    }

    handleTiltSelect(event) {
        this.tilt = Number(event.currentTarget.dataset.value);
        this.syncMap();
    }

    handleOrientationChange(event) {
        this.orientation = Number(event.detail.value);
        this.syncMap();
    }

    // ---------- Paso 4 · Consumo ----------

    get peopleCards() {
        return [2, 3, 4, 5].map((n) => ({
            value: n,
            key: `p${n}`,
            label: n === 5 ? '5 o más' : String(n),
            pressed: String(this.people === n),
            className: this.people === n ? 'card card_small card_selected' : 'card card_small'
        }));
    }

    get scheduleCards() {
        return SCHEDULES.map(({ value, label }) => ({
            value,
            key: value,
            label,
            pressed: String(this.schedule === value),
            className: this.schedule === value ? 'card card_small card_selected' : 'card card_small'
        }));
    }

    get consumptionValid() {
        if (!this.knowsConsumption) {
            return true;
        }
        const value = Number(this.annualConsumption);
        return Number.isInteger(value) && value >= 500 && value <= 50000;
    }

    get estimatedConsumption() {
        return this.consumptionByPeople[this.people] || DEFAULT_CONSUMPTION[this.people];
    }

    handleKnowsToggle(event) {
        this.knowsConsumption = event.target.checked;
    }

    handleConsumptionChange(event) {
        this.annualConsumption = event.target.value;
    }

    handlePeopleSelect(event) {
        this.people = Number(event.currentTarget.dataset.value);
    }

    handleScheduleSelect(event) {
        this.schedule = event.currentTarget.dataset.value;
    }

    // ---------- Resumen "Tu selección" ----------

    get showSummary() {
        return this.step >= 2 && this.selectedAddress;
    }

    get summaryItems() {
        const items = [{ key: 'dir', label: 'Dirección', value: this.selectedAddress.label }];
        if (this.points.length >= MIN_POINTS) {
            items.push({ key: 'sup', label: 'Superficie', value: `${formatNumber(this.area, 1)} m²` });
        }
        if (this.step >= 3) {
            const tilt = TILTS.find((t) => t.value === this.tilt);
            items.push({ key: 'inc', label: 'Inclinación', value: `${tilt.label} (${tilt.degrees})` });
            items.push({ key: 'ori', label: 'Orientación', value: `${this.headingName} (${this.orientationDegrees})` });
        }
        if (this.step >= 4) {
            let consumption = '—';
            if (!this.knowsConsumption) {
                const label = this.people === 5 ? '5 o más personas' : `${this.people} personas`;
                consumption = `≈ ${formatNumber(this.estimatedConsumption)} kWh/año (${label})`;
            } else if (this.consumptionValid) {
                consumption = `${formatNumber(Number(this.annualConsumption))} kWh/año`;
            }
            items.push({ key: 'con', label: 'Consumo', value: consumption });
            items.push({ key: 'hor', label: 'Horario', value: SCHEDULES.find((s) => s.value === this.schedule).label });
        }
        return items;
    }

    // ---------- Cálculo ----------

    runCalculation() {
        this.calculating = true;
        this.calcError = undefined;
        const c = centroid(this.points);
        const a = this.selectedAddress;
        const input = {
            simulationId: this.simulationId,
            address: a.label,
            street: a.street,
            houseNumber: a.houseNumber,
            postalCode: a.postalCode,
            city: a.city,
            province: a.province,
            lat: a.lat,
            lon: a.lon,
            roofPoints: JSON.stringify(this.points.map((p) => [p.lat, p.lng])),
            centerLat: c.lat,
            centerLon: c.lng,
            area: this.area,
            tilt: this.tilt,
            orientation: this.isFlat ? 0 : this.orientation,
            knowsConsumption: this.knowsConsumption,
            people: this.knowsConsumption ? null : this.people,
            annualConsumption: this.knowsConsumption ? Number(this.annualConsumption) : null,
            schedule: this.schedule
        };
        calculate({ inputJson: JSON.stringify(input) })
            .then((result) => {
                if (result.simulationId !== this.simulationId) {
                    this.opportunityId = undefined;
                    this.quoteSuccess = false;
                }
                this.result = result;
                this.simulationId = result.simulationId;
                this.showResult = true;
                this.syncMap();
            })
            .catch((error) => {
                this.calcError = this.errorMessage(error);
            })
            .finally(() => {
                this.calculating = false;
            });
    }

    get view() {
        const r = this.result;
        if (!r) {
            return {};
        }
        return {
            panels: formatNumber(r.panels),
            kwp: formatNumber(r.kwp, 2),
            production: formatNumber(r.annualProduction),
            savings: formatNumber(r.savings),
            savingsPct: formatNumber(r.savingsPct, 0),
            payback: formatNumber(r.paybackYears, 1),
            investment: formatNumber(r.investment),
            selfPct: formatNumber(r.selfConsumptionPct, 0),
            surplusPct: formatNumber(r.surplusPct, 0),
            co2: formatNumber(r.co2Kg),
            trees: formatNumber(r.trees),
            km: formatNumber(r.evKm),
            barrels: formatNumber(r.barrels, 1),
            source: r.fromPvgis ? 'PVGIS' : 'valores medios'
        };
    }

    get resultViable() {
        return this.result && this.result.viable;
    }

    get warnings() {
        return ((this.result && this.result.warnings) || []).map((w, i) => {
            const icon = { info: 'utility:info', warning: 'utility:warning', error: 'utility:error' }[w.type];
            return { key: `w${i}`, message: w.message, icon, className: `alert alert_${w.type}` };
        });
    }

    get hasWarnings() {
        return this.warnings.length > 0;
    }

    get chart() {
        const r = this.result;
        if (!r || !r.viable) {
            return null;
        }
        const width = 340;
        const height = 150;
        const top = 10;
        const bottom = 20;
        const plot = height - top - bottom;
        const values = r.monthlyProduction || [];
        const max = Math.max(r.monthlyConsumption, ...values) * 1.1 || 1;
        const slot = width / 12;
        const bars = values.map((v, i) => {
            const h = (v / max) * plot;
            return {
                key: `m${i}`,
                x: (i * slot + slot * 0.18).toFixed(1),
                y: (top + plot - h).toFixed(1),
                width: (slot * 0.64).toFixed(1),
                height: h.toFixed(1),
                labelX: (i * slot + slot / 2).toFixed(1),
                label: MONTHS[i],
                title: `${MONTHS[i]}: ${formatNumber(v)} kWh`
            };
        });
        return {
            viewBox: `0 0 ${width} ${height}`,
            bars,
            labelY: height - 5,
            lineY: (top + plot - (r.monthlyConsumption / max) * plot).toFixed(1),
            width,
            consumption: formatNumber(r.monthlyConsumption)
        };
    }

    get canRequestQuote() {
        return this.resultViable && !this.opportunityId;
    }

    handleModifyData() {
        this.goToStep(4);
    }

    handleModifySurface() {
        this.goToStep(2);
    }

    async handleNewSimulation() {
        const ok = await LightningConfirm.open({
            message: '¿Quieres empezar una nueva simulación? Se perderán los datos actuales.',
            label: 'Nueva simulación',
            theme: 'default'
        });
        if (!ok) {
            return;
        }
        this.step = 1;
        this.showResult = false;
        this.query = '';
        this.results = [];
        this.searchError = undefined;
        this.selectedAddress = undefined;
        this.editingAddress = false;
        this.points = [];
        this.area = 0;
        this.pointsMessage = undefined;
        this.tilt = 30;
        this.orientation = 0;
        this.knowsConsumption = true;
        this.annualConsumption = undefined;
        this.people = 3;
        this.schedule = ALL_DAY;
        this.result = undefined;
        this.simulationId = undefined;
        this.opportunityId = undefined;
        this.quoteSuccess = false;
        this.calcError = undefined;
        if (this.map) {
            this.map.setView(SPAIN_VIEW.center, SPAIN_VIEW.zoom);
        }
        this.syncMap(true);
    }

    // ---------- Solicitar presupuesto ----------

    handleOpenQuote() {
        this.quote = { firstName: '', lastName: '', email: '', phone: '', privacy: false, marketing: false };
        this.quoteError = undefined;
        this.showQuote = true;
    }

    handleCloseQuote() {
        if (!this.sendingQuote) {
            this.showQuote = false;
        }
    }

    handleQuoteKeyDown(event) {
        if (event.key === 'Escape') {
            this.handleCloseQuote();
        }
    }

    handleQuoteField(event) {
        const field = event.target.dataset.field;
        const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
        this.quote = { ...this.quote, [field]: value };
        if (field === 'phone') {
            event.target.setCustomValidity('');
        }
    }

    handleSendQuote() {
        const inputs = [...this.template.querySelectorAll('.quote-input')];
        const phone = inputs.find((i) => i.dataset.field === 'phone');
        phone.setCustomValidity(
            this.quote.phone && !isValidSpanishPhone(this.quote.phone) ? 'Introduce un teléfono español válido' : ''
        );
        const valid = inputs.reduce((ok, input) => input.reportValidity() && ok, true);
        if (!valid) {
            return;
        }
        this.sendingQuote = true;
        this.quoteError = undefined;
        const request = {
            firstName: this.quote.firstName.trim(),
            lastName: this.quote.lastName.trim(),
            email: this.quote.email.trim(),
            phone: normalizePhone(this.quote.phone),
            privacyAccepted: this.quote.privacy,
            marketingAccepted: this.quote.marketing
        };
        requestQuote({ simulationId: this.simulationId, requestJson: JSON.stringify(request) })
            .then((opportunityId) => {
                this.opportunityId = opportunityId;
                this.quoteSuccess = true;
                this.showQuote = false;
            })
            .catch((error) => {
                this.quoteError = this.errorMessage(error);
            })
            .finally(() => {
                this.sendingQuote = false;
            });
    }

    handleViewOpportunity() {
        this[NavigationMixin.Navigate]({
            type: 'standard__recordPage',
            attributes: { recordId: this.opportunityId, objectApiName: 'Opportunity', actionName: 'view' }
        });
    }

    errorMessage(error) {
        if (error && error.body && error.body.message) {
            return error.body.message;
        }
        return (error && error.message) || 'Se ha producido un error inesperado.';
    }
}