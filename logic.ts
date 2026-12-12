import { Route, Ester, ExtraKey, type HRTMode } from './src/domain/types';
import { CorePK, T_CorePK, isTestosteroneEster as isTestosterone, isUnmodelledDrug, isPlausibleBirthYear } from './src/domain/constants';
import { resolveParams, getBioavailabilityMultiplier as bioavailability } from './src/domain/dispatch';
import { PrecomputedEventModel, computeMaxLifetimeH } from './src/domain/shared/eventModel';
import { convertToPgMl, convertToNgDl, isT_LabUnit } from './src/domain/labs';
export { Route, Ester, ExtraKey, type HRTMode, isTestosterone, convertToPgMl, convertToNgDl, isT_LabUnit };
export { getToE2Factor, SL_TIER_ORDER, SublingualTierParams } from './src/domain/constants';

const formulary: Record<HRTMode, Partial<Record<Route, Ester[]>>> = {
    transfem: {
        injection: [Ester.EB, Ester.EV, Ester.EC, Ester.EN, Ester.EU, Ester.LEUP, Ester.TRIP],
        oral: [Ester.E2, Ester.EV, Ester.CPA, Ester.SPIRO, Ester.BICA, Ester.MPA, Ester.RLX],
        sublingual: [Ester.E2, Ester.EV], gel: [Ester.E2], patchApply: [Ester.E2], patchRemove: [Ester.E2],
    },
    transmasc: {
        injection: [Ester.TC, Ester.TE, Ester.TU], sc: [Ester.TC, Ester.TE, Ester.TU],
        gel: [Ester.T], oral: [Ester.TU], nasal: [Ester.T], pellet: [Ester.T],
        patchApply: [Ester.T], patchRemove: [Ester.T],
    },
};
export function routesForMode(mode: HRTMode): Route[] {
    return Object.keys(formulary[mode]) as Route[];
}
export function estersForRoute(route: Route, mode: HRTMode): Ester[] {
    return formulary[mode][route] ?? [];
}
export function isRecordOnly(ester: Ester) {
    return ester !== Ester.SPIRO && isUnmodelledDrug(ester);
}

export interface DoseEvent {
    id: string;
    route: Route;
    timeH: number; // Hours since 1970
    doseMG: number; // Dose in mg (of the ester/compound), NOT E2-equivalent
    ester: Ester;
    extras: Partial<Record<ExtraKey, number>>;
    /** Set when the event was created by applying a protocol; snapshot of its name. */
    protocolId?: string;
    protocolName?: string;
}

/** One drug line inside a protocol. Doses are the compound's own mg (not E2-equivalent). */
export interface ProtocolItem {
    id: string;
    route: Route;
    ester: Ester;
    doseMG: number;
    extras: Partial<Record<ExtraKey, number>>;
}

/** A named, reusable multi-drug regimen the user can log in one action. */
export interface Protocol {
    id: string;
    name: string;
    note?: string;
    items: ProtocolItem[];
    createdAt: number;
    updatedAt: number;
}

/** Build one DoseEvent per protocol item at the given hour, tagged with the protocol. */
export function protocolItemsToEvents(
    protocol: Protocol,
    timeH: number,
    makeId: () => string
): DoseEvent[] {
    return protocol.items.map(item => ({
        id: makeId(),
        route: item.route,
        timeH,
        doseMG: item.doseMG,
        ester: item.ester,
        extras: item.extras ? { ...item.extras } : {},
        protocolId: protocol.id,
        protocolName: protocol.name
    }));
}

export interface SimulationResult {
    timeH: number[];
    concPGmL: number[];
    concPGmL_E2: number[];
    concNGdL_T: number[];
    concPGmL_CPA: number[];
    /** Per-antiandrogen concentration curves, in each drug's native unit. */
    concAA: Partial<Record<Ester, number[]>>;
    auc: number;
}

// --- Lab Results & Calibration ---

export interface LabResult {
    id: string;
    timeH: number;
    concValue: number; // Value in the user's unit
    unit: 'pg/ml' | 'pmol/l' | 'ng/dl' | 'nmol/l';
}

export function createCalibrationInterpolator(sim: SimulationResult | null, results: LabResult[], mode: HRTMode = 'transfem') {
    if (!sim || !results.length) return (_timeH: number) => 1;
    const testosterone = mode === 'transmasc';
    const interpolate = testosterone ? interpolateConcentration_T : interpolateConcentration_E2;
    const convert = testosterone ? convertToNgDl : convertToPgMl;
    const points = results.filter(r => isT_LabUnit(r.unit) === testosterone)
        .map(r => {
            const obs = convert(r.concValue, r.unit);
            const pred = interpolate(sim, r.timeH);
            if (pred === null || !Number.isFinite(pred) || pred < 1 || obs <= 0) return null;
            // Clamp the ratio between 0.01x (100-fold below model, i.e. the user's
            // measured level is far lower than predicted — unusual but bounded) and
            // 100x (allows for significant real-world PK variability while preventing
            // extreme outliers from dominating the calibration).
            const ratio = Math.max(0.01, Math.min(100, obs / pred));
            return { timeH: r.timeH, ratio };
        })
        .filter((p): p is { timeH: number; ratio: number } => !!p)
        .sort((a, b) => a.timeH - b.timeH);

    if (!points.length) return (_timeH: number) => 1;
    if (points.length === 1) {
        const r0 = points[0].ratio;
        return (_timeH: number) => r0;
    }

    return (timeH: number) => {
        if (timeH <= points[0].timeH) return points[0].ratio;
        if (timeH >= points[points.length - 1].timeH) return points[points.length - 1].ratio;
        // binary search
        let low = 0;
        let high = points.length - 1;
        while (high - low > 1) {
            const mid = Math.floor((low + high) / 2);
            if (points[mid].timeH === timeH) return points[mid].ratio;
            if (points[mid].timeH < timeH) low = mid;
            else high = mid;
        }
        const p1 = points[low];
        const p2 = points[high];
        const t = (timeH - p1.timeH) / (p2.timeH - p1.timeH);
        const r = p1.ratio + (p2.ratio - p1.ratio) * t;
        return Math.max(0.01, Math.min(100, r));
    };
}

// --- Compression Utilities ---

export async function compressData(data: string): Promise<string> {
    const stream = new Blob([data]).stream().pipeThrough(new CompressionStream('gzip'));
    const response = new Response(stream);
    const blob = await response.blob();
    const buffer = await blob.arrayBuffer();
    // Convert to base64
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
}

export async function decompressData(base64: string): Promise<string> {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    const response = new Response(stream);
    return await response.text();
}

export interface AntiandrogenInfo {
    ester: Ester;
    name: string;
    /** Display unit for the simulated concentration. */
    unit: 'ng/mL' | 'µg/mL';
    /** Factor from mg of drug in the body to the display unit per mL. */
    mgToUnit: number;
    /** Factor from the display unit to pg/mL, used only for the legacy combined curve. */
    unitToPg: number;
    /** Apparent volume of distribution (L/kg) for the active moiety. */
    vdPerKG: number;
    /** Oral bioavailability of the modelled active moiety. */
    F: number;
    /** First-order absorption rate constant (1/h). */
    kAbs: number;
    /** Terminal half-life (hours), shown in the UI. */
    halfLifeH: number;
    /** Terminal elimination rate constant (1/h). */
    kElim: number;
    /** A representative daily dose, for the dose hint. */
    defaultDoseMG: number;
    /** Accent colour used by the chart and overview cards. */
    color: string;
}

/**
 * Antiandrogen PK parameters. These are intentionally simple one-compartment
 * oral models: the aim is a plausible shape for tracking, not a substitute for
 * therapeutic drug monitoring.
 */
export const ANTIANDROGEN_INFO: Record<string, AntiandrogenInfo> = {
    [Ester.CPA]: {
        ester: Ester.CPA,
        name: 'Cyproterone Acetate',
        unit: 'ng/mL',
        mgToUnit: 1e6,
        unitToPg: 1e3,
        vdPerKG: 14.0,
        F: 0.7,
        kAbs: 1.0,
        halfLifeH: 40.8,
        kElim: 0.017,
        defaultDoseMG: 12.5,
        color: '#8b5cf6'
    },
    [Ester.SPIRO]: {
        ester: Ester.SPIRO,
        name: 'Spironolactone (active metabolites)',
        unit: 'ng/mL',
        mgToUnit: 1e6,
        unitToPg: 1e3,
        vdPerKG: 6.0,
        F: 0.85,
        kAbs: 0.8,
        halfLifeH: 16.5,
        kElim: Math.LN2 / 16.5,
        defaultDoseMG: 100,
        color: '#14b8a6'
    },
    [Ester.BICA]: {
        ester: Ester.BICA,
        name: 'Bicalutamide',
        unit: 'µg/mL',
        mgToUnit: 1e3,
        unitToPg: 1e6,
        vdPerKG: 0.6,
        F: 0.9,
        kAbs: 0.5,
        halfLifeH: 139.2,
        kElim: Math.LN2 / 139.2,
        defaultDoseMG: 50,
        color: '#f59e0b'
    }
};

export const ANTIANDROGEN_ESTERS: Ester[] = [Ester.CPA, Ester.SPIRO, Ester.BICA];

export function getAntiandrogenInfo(ester: Ester): AntiandrogenInfo | undefined {
    return ANTIANDROGEN_INFO[ester];
}

export function isAntiandrogen(ester: Ester): boolean {
    return !!ANTIANDROGEN_INFO[ester];
}

export function getBioavailabilityMultiplier(route: Route, ester: Ester, extras: DoseEvent['extras'] = {}) {
    return getAntiandrogenInfo(ester)?.F ?? bioavailability(route, ester, extras);
}

// Retain this fork's three oral antiandrogen models, independently of the E2/T curves.
function antiandrogenAmount(event: DoseEvent, info: AntiandrogenInfo) {
    const { F, kAbs, kElim } = info;
    const scale = event.doseMG * F * kAbs / (kAbs - kElim);
    return (hour: number) => {
        const t = hour - event.timeH;
        return t <= 0 ? 0 : scale * (Math.exp(-kElim * t) - Math.exp(-kAbs * t));
    };
}

export function runSimulation(events: DoseEvent[], bodyWeightKG: number, birthYear: number | null = null): SimulationResult | null {
    const sorted = events.filter(e => !isRecordOnly(e.ester) && Number.isFinite(e.timeH)).sort((a,b) => a.timeH - b.timeH);
    if (!sorted.length || !(bodyWeightKG > 0)) return null;
    const born = isPlausibleBirthYear(birthYear) ? birthYear : null;
    const models = sorted.filter(e => e.route !== Route.patchRemove).map(e => {
        const aa = getAntiandrogenInfo(e.ester);
        if (aa) return { ester: e.ester, start: e.timeH, end: e.timeH + 14 / aa.kElim, amount: antiandrogenAmount(e, aa) };
        const family = sorted.filter(other => isTestosterone(other.ester) === isTestosterone(e.ester));
        const params = resolveParams(e, born, bodyWeightKG);
        const model = new PrecomputedEventModel(e, family, params);
        return { ester: e.ester, start: e.timeH, end: e.timeH + computeMaxLifetimeH(params, e, family), amount: (t: number) => model.amount(t) };
    });
    const start = sorted[0].timeH - 24;
    const end = Math.max(sorted[sorted.length - 1].timeH + 336, Date.now() / 3600000 + 24);
    const steps = Math.min(50000, Math.max(2000, Math.ceil(end - start)));
    const grid = Array.from({ length: steps + 1 }, (_, i) => start + i * (end - start) / steps);
    const timeH = Array.from(new Set([...grid, ...sorted.map(e => e.timeH)])).sort((a, b) => a - b);
    const concPGmL_E2: number[] = [], concNGdL_T: number[] = [], concPGmL: number[] = [];
    const concAA: SimulationResult['concAA'] = {};
    for (const ester of ANTIANDROGEN_ESTERS) concAA[ester] = [];
    let auc = 0;
    for (const [i, t] of timeH.entries()) {
        let e2 = 0, testosterone = 0, aaTotal = 0;
        const amounts: Partial<Record<Ester, number>> = {};
        for (const model of models) {
            if (t < model.start || t > model.end) continue;
            const mg = model.amount(t);
            if (isTestosterone(model.ester)) testosterone += mg;
            else if (isAntiandrogen(model.ester)) amounts[model.ester] = (amounts[model.ester] ?? 0) + mg;
            else e2 += mg;
        }
        for (const ester of ANTIANDROGEN_ESTERS) {
            const info = ANTIANDROGEN_INFO[ester];
            const value = (amounts[ester] ?? 0) * info.mgToUnit / (info.vdPerKG * bodyWeightKG * 1000);
            concAA[ester]!.push(value);
            aaTotal += value * info.unitToPg;
        }
        concNGdL_T.push(testosterone * 1e5 / (T_CorePK.vdPerKG * bodyWeightKG));
        concPGmL_E2.push(e2 * 1e6 / (CorePK.vdPerKG * bodyWeightKG));
        concPGmL.push(concPGmL_E2[i] + aaTotal);
        if (i) auc += (concPGmL_E2[i] + concPGmL_E2[i - 1]) * (t - timeH[i - 1]) / 2;
    }
    return { timeH, concPGmL, concPGmL_E2, concNGdL_T, concPGmL_CPA: concAA[Ester.CPA]!, concAA, auc };
}

export function interpolateConcentration_T(sim: SimulationResult, hour: number) {
    return interpolateSeries(sim.timeH, sim.concNGdL_T, hour);
}

export function interpolateConcentration(sim: SimulationResult, hour: number): number | null {
    if (!sim.timeH.length) return null;
    if (hour <= sim.timeH[0]) return sim.concPGmL[0];
    if (hour >= sim.timeH[sim.timeH.length - 1]) return sim.concPGmL[sim.concPGmL.length - 1];

    // Binary search for efficiency
    let low = 0;
    let high = sim.timeH.length - 1;

    while (high - low > 1) {
        const mid = Math.floor((low + high) / 2);
        if (sim.timeH[mid] === hour) return sim.concPGmL[mid];
        if (sim.timeH[mid] < hour) low = mid;
        else high = mid;
    }

    const t0 = sim.timeH[low];
    const t1 = sim.timeH[high];
    const c0 = sim.concPGmL[low];
    const c1 = sim.concPGmL[high];

    if (t1 === t0) return c0;
    const ratio = (hour - t0) / (t1 - t0);
    return c0 + (c1 - c0) * ratio;
}

export function interpolateConcentration_E2(sim: SimulationResult, hour: number): number | null {
    if (!sim.timeH.length) return null;
    if (hour <= sim.timeH[0]) return sim.concPGmL_E2[0];
    if (hour >= sim.timeH[sim.timeH.length - 1]) return sim.concPGmL_E2[sim.concPGmL_E2.length - 1];

    // Binary search for efficiency
    let low = 0;
    let high = sim.timeH.length - 1;

    while (high - low > 1) {
        const mid = Math.floor((low + high) / 2);
        if (sim.timeH[mid] === hour) return sim.concPGmL_E2[mid];
        if (sim.timeH[mid] < hour) low = mid;
        else high = mid;
    }

    const t0 = sim.timeH[low];
    const t1 = sim.timeH[high];
    const c0 = sim.concPGmL_E2[low];
    const c1 = sim.concPGmL_E2[high];

    if (t1 === t0) return c0;
    const ratio = (hour - t0) / (t1 - t0);
    return c0 + (c1 - c0) * ratio;
}

function interpolateSeries(timeH: number[], values: number[], hour: number): number | null {
    if (!timeH.length || !values.length) return null;
    if (hour <= timeH[0]) return values[0];
    if (hour >= timeH[timeH.length - 1]) return values[values.length - 1];

    let low = 0;
    let high = timeH.length - 1;

    while (high - low > 1) {
        const mid = Math.floor((low + high) / 2);
        if (timeH[mid] === hour) return values[mid];
        if (timeH[mid] < hour) low = mid;
        else high = mid;
    }

    const t0 = timeH[low];
    const t1 = timeH[high];
    const c0 = values[low];
    const c1 = values[high];

    if (t1 === t0) return c0;
    const ratio = (hour - t0) / (t1 - t0);
    return c0 + (c1 - c0) * ratio;
}

/** Interpolate one antiandrogen curve (native unit of that drug). */
export function interpolateConcentration_AA(sim: SimulationResult, ester: Ester, hour: number): number | null {
    const series = sim.concAA?.[ester] ?? (ester === Ester.CPA ? sim.concPGmL_CPA : undefined);
    if (!series || !series.length) return 0;
    return interpolateSeries(sim.timeH, series, hour);
}

export function interpolateConcentration_CPA(sim: SimulationResult, hour: number): number | null {
    return interpolateConcentration_AA(sim, Ester.CPA, hour);
}

// --- Encryption Utils ---

async function generateKey(password: string, salt: Uint8Array, iterations: number = 600000) {
    const enc = new TextEncoder();
    const keyMaterial = await window.crypto.subtle.importKey(
        "raw",
        enc.encode(password),
        { name: "PBKDF2" },
        false,
        ["deriveKey"]
    );
    return window.crypto.subtle.deriveKey(
        {
            name: "PBKDF2",
            salt: salt as any,
            iterations: iterations,
            hash: "SHA-256"
        },
        keyMaterial,
        { name: "AES-GCM", length: 256 },
        false,
        ["encrypt", "decrypt"]
    );
}

function buffToBase64(buff: Uint8Array): string {
    const bin = Array.from(buff, (byte) => String.fromCharCode(byte)).join("");
    return btoa(bin);
}

function base64ToBuff(b64: string): Uint8Array {
    const bin = atob(b64);
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export async function encryptData(text: string, customPassword?: string): Promise<{ data: string, password: string }> {
    const password = customPassword || buffToBase64(window.crypto.getRandomValues(new Uint8Array(12)));
    const salt = window.crypto.getRandomValues(new Uint8Array(16));
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const iterations = 600000;
    const key = await generateKey(password, salt, iterations);
    const enc = new TextEncoder();
    const encrypted = await window.crypto.subtle.encrypt(
        { name: "AES-GCM", iv: iv as any },
        key,
        enc.encode(text)
    );

    const bundle = {
        encrypted: true,
        iv: buffToBase64(iv),
        salt: buffToBase64(salt),
        iter: iterations,
        data: buffToBase64(new Uint8Array(encrypted))
    };
    return {
        data: JSON.stringify(bundle),
        password
    };
}

export async function decryptData(jsonString: string, password: string): Promise<string | null> {
    try {
        const bundle = JSON.parse(jsonString);
        if (!bundle.encrypted) return jsonString;

        const salt = base64ToBuff(bundle.salt);
        const iv = base64ToBuff(bundle.iv);
        const data = base64ToBuff(bundle.data);
        const iterations = (typeof bundle.iter === 'number' && bundle.iter > 0) ? bundle.iter : 100000;

        const key = await generateKey(password, salt, iterations);
        const decrypted = await window.crypto.subtle.decrypt(
            { name: "AES-GCM", iv: iv as any },
            key,
            data as any
        );
        return new TextDecoder().decode(decrypted);
    } catch (e) {
        console.error(e);
        return null;
    }
}
