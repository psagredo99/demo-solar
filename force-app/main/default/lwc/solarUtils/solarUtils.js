const EARTH_RADIUS = 6378137;
const D2R = Math.PI / 180;
const HEADINGS = ['Norte', 'Noreste', 'Este', 'Sureste', 'Sur', 'Suroeste', 'Oeste', 'Noroeste'];

/** Área (m²) de un polígono sobre la esfera terrestre. points: [{lat, lng}] */
export function geodesicArea(points) {
    if (!points || points.length < 3) {
        return 0;
    }
    let area = 0;
    for (let i = 0; i < points.length; i++) {
        const p1 = points[i];
        const p2 = points[(i + 1) % points.length];
        area += (p2.lng - p1.lng) * D2R * (2 + Math.sin(p1.lat * D2R) + Math.sin(p2.lat * D2R));
    }
    return Math.round(Math.abs((area * EARTH_RADIUS * EARTH_RADIUS) / 2) * 10) / 10;
}

export function centroid(points) {
    const n = points.length;
    const sum = points.reduce((acc, p) => ({ lat: acc.lat + p.lat, lng: acc.lng + p.lng }), { lat: 0, lng: 0 });
    return { lat: sum.lat / n, lng: sum.lng / n };
}

/** Convención PVGIS: 0 = Sur, -90 = Este, 90 = Oeste, ±180 = Norte. Devuelve el acimut desde el norte. */
export function azimuthOf(orientation) {
    return (((180 + orientation) % 360) + 360) % 360;
}

export function headingLabel(orientation) {
    return HEADINGS[Math.round(azimuthOf(orientation) / 45) % 8];
}

export function isUnfavourable(tilt, orientation) {
    return tilt !== 0 && Math.abs(orientation) > 112.5;
}

/** Formato español: punto de miles (también con 4 cifras) y coma decimal. */
export function formatNumber(value, decimals = 0) {
    if (value === null || value === undefined || isNaN(value)) {
        return '-';
    }
    const fixed = Math.abs(Number(value)).toFixed(decimals);
    const [intPart, decPart] = fixed.split('.');
    const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    const sign = Number(value) < 0 && Number(fixed) !== 0 ? '-' : '';
    return sign + grouped + (decPart ? ',' + decPart : '');
}

export function normalizePhone(phone) {
    return (phone || '').replace(/\s+/g, '');
}

export function isValidSpanishPhone(phone) {
    return /^(\+34)?[6789]\d{8}$/.test(normalizePhone(phone));
}