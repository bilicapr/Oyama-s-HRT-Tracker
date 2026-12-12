import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { DoseEvent, Route, Ester, HRTMode, isTestosterone, isT_LabUnit, interpolateConcentration_T, estersForRoute, runSimulation, interpolateConcentration_E2, interpolateConcentration_AA, ANTIANDROGEN_ESTERS, LabResult, createCalibrationInterpolator, decompressData, decryptData, encryptData, Protocol, ProtocolItem, ExtraKey, protocolItemsToEvents } from '../../logic';
import { isPlausibleBirthYear } from '../domain/constants';
import { formatDate } from '../utils/helpers';
import { useTranslation } from '../contexts/LanguageContext';
import { cloudService } from '../services/cloud';

export interface DoseTemplate {
    id: string;
    name: string;
    route: Route;
    ester: Ester;
    doseMG: number;
    extras: any;
    createdAt: number;
}

export const useAppData = (
    showDialog: (type: 'alert' | 'confirm', message: string, onConfirm?: () => void) => void,
    token: string | null
) => {
    const { t, lang } = useTranslation();

    // --- State ---
    const [events, setEvents] = useState<DoseEvent[]>(() => {
        const saved = localStorage.getItem('hrt-events');
        return saved ? JSON.parse(saved) : [];
    });
    const [weight, setWeight] = useState<number>(() => {
        const saved = localStorage.getItem('hrt-weight');
        return saved ? parseFloat(saved) : 70.0;
    });
    const [labResults, setLabResults] = useState<LabResult[]>(() => {
        const saved = localStorage.getItem('hrt-lab-results');
        return saved ? JSON.parse(saved) : [];
    });
    const [doseTemplates, setDoseTemplates] = useState<DoseTemplate[]>(() => {
        const saved = localStorage.getItem('hrt-dose-templates');
        return saved ? JSON.parse(saved) : [];
    });
    const [protocols, setProtocols] = useState<Protocol[]>(() => {
        const saved = localStorage.getItem('hrt-protocols');
        return saved ? JSON.parse(saved) : [];
    });

    const [hrtMode, setHrtMode] = useState<HRTMode>(() => localStorage.getItem('hrt-mode') === 'transmasc' ? 'transmasc' : 'transfem');
    const [birthYear, setBirthYear] = useState<number | null>(() => {
        const year = Number(localStorage.getItem('hrt-birth-year'));
        return isPlausibleBirthYear(year) ? year : null;
    });
    const restoreProfile = (data: { hrtMode?: unknown; birthYear?: unknown }) => {
        if (data.hrtMode === 'transmasc' || data.hrtMode === 'transfem') setHrtMode(data.hrtMode);
        if (data.birthYear === null || isPlausibleBirthYear(data.birthYear)) setBirthYear(data.birthYear as number | null);
    };
    useEffect(() => { localStorage.setItem('hrt-mode', hrtMode); }, [hrtMode]);
    useEffect(() => {
        if (birthYear === null) localStorage.removeItem('hrt-birth-year');
        else localStorage.setItem('hrt-birth-year', String(birthYear));
    }, [birthYear]);
    const [currentTime, setCurrentTime] = useState(new Date());
    const [syncStatus, setSyncStatus] = useState<'idle' | 'saving' | 'loading' | 'error'>('idle');

    // Track whether initial cloud load has completed (to avoid saving stale data back)
    const cloudLoadedRef = useRef(false);
    const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    // Track the previous token to detect login/logout transitions
    const prevTokenRef = useRef<string | null>(token);

    // --- Persist to localStorage ---
    useEffect(() => { localStorage.setItem('hrt-events', JSON.stringify(events)); }, [events]);
    useEffect(() => { localStorage.setItem('hrt-weight', weight.toString()); }, [weight]);
    useEffect(() => { localStorage.setItem('hrt-lab-results', JSON.stringify(labResults)); }, [labResults]);
    useEffect(() => { localStorage.setItem('hrt-dose-templates', JSON.stringify(doseTemplates)); }, [doseTemplates]);
    useEffect(() => { localStorage.setItem('hrt-protocols', JSON.stringify(protocols)); }, [protocols]);

    // --- Auto-load from cloud on login ---
    useEffect(() => {
        const wasLoggedOut = !prevTokenRef.current;
        prevTokenRef.current = token;

        if (!token) {
            cloudLoadedRef.current = false;
            return;
        }

        // Only load from cloud when token appears (login) or on first mount with token
        if (wasLoggedOut || !cloudLoadedRef.current) {
            let cancelled = false;
            setSyncStatus('loading');
            cloudService.load(token).then(data => {
                if (cancelled) return;
                cloudLoadedRef.current = true;
                setSyncStatus('idle');
                if (data && typeof data === 'object') {
                    restoreProfile(data);
                    if (Array.isArray(data.events)) setEvents(data.events);
                    if (typeof data.weight === 'number' && data.weight > 0) setWeight(data.weight);
                    if (Array.isArray(data.labResults)) setLabResults(data.labResults);
                    if (Array.isArray(data.doseTemplates)) setDoseTemplates(data.doseTemplates);
                    if (Array.isArray(data.protocols)) setProtocols(sanitizeImportedProtocols(data.protocols));
                }
            }).catch(err => {
                if (cancelled) return;
                console.error('Cloud load failed:', err);
                cloudLoadedRef.current = true; // Don't block saving
                setSyncStatus('error');
            });
            return () => { cancelled = true; };
        }
    }, [token]);

    // --- Auto-save to cloud with 1.5s debounce ---
    const saveToCloud = useCallback(() => {
        if (!token || !cloudLoadedRef.current) return;
        setSyncStatus('saving');
        const exportData = {
            events,
            weight,
            labResults,
            doseTemplates,
            protocols, hrtMode, birthYear
        };
        cloudService.save(token, exportData).then(() => {
            setSyncStatus('idle');
        }).catch(err => {
            console.error('Cloud save failed:', err);
            setSyncStatus('error');
        });
    }, [token, events, weight, labResults, doseTemplates, protocols, hrtMode, birthYear]);

    useEffect(() => {
        // Don't save until cloud data has been loaded first
        if (!token || !cloudLoadedRef.current) return;

        if (debounceTimerRef.current) {
            clearTimeout(debounceTimerRef.current);
        }
        debounceTimerRef.current = setTimeout(() => {
            saveToCloud();
        }, 1500);

        return () => {
            if (debounceTimerRef.current) {
                clearTimeout(debounceTimerRef.current);
            }
        };
    }, [events, weight, labResults, doseTemplates, protocols, hrtMode, birthYear, token, saveToCloud]);

    // --- Timer ---
    useEffect(() => {
        const timer = setInterval(() => setCurrentTime(new Date()), 60000);
        return () => clearInterval(timer);
    }, []);

    // Only the view is filtered. Storage, backups and sync retain both modes.
    const masculine = hrtMode === 'transmasc';
    const activeEvents = useMemo(() => events.filter(e => isTestosterone(e.ester) === masculine), [events, masculine]);
    const activeLabs = useMemo(() => labResults.filter(l => isT_LabUnit(l.unit) === masculine), [labResults, masculine]);
    const activeProtocols = useMemo(() => protocols.filter(p => p.items.every(i => isTestosterone(i.ester) === masculine)), [protocols, masculine]);
    const simulation = useMemo(() => runSimulation(activeEvents, weight, birthYear), [activeEvents, weight, birthYear]);
    const calibrationFn = useMemo(() => createCalibrationInterpolator(simulation, activeLabs, hrtMode), [simulation, activeLabs, hrtMode]);
    const currentLevel = useMemo(() => {
        if (!simulation) return 0;
        const h = currentTime.getTime() / 3600000;
        const interpolate = masculine ? interpolateConcentration_T : interpolateConcentration_E2;
        return (interpolate(simulation, h) ?? 0) * calibrationFn(h);
    }, [simulation, currentTime, calibrationFn, masculine]);

    const currentAntiandrogens = useMemo(() => {
        const levels: Partial<Record<Ester, number>> = {};
        if (!simulation) return levels;
        const h = currentTime.getTime() / 3600000;
        for (const ester of ANTIANDROGEN_ESTERS) {
            levels[ester] = interpolateConcentration_AA(simulation, ester, h) || 0;
        }
        return levels;
    }, [simulation, currentTime]);

    const groupedEvents = useMemo(() => {
        const sorted = [...activeEvents].sort((a, b) => b.timeH - a.timeH);
        const groups: Record<string, DoseEvent[]> = {};
        sorted.forEach(e => {
            const d = formatDate(new Date(e.timeH * 3600000), lang);
            if (!groups[d]) groups[d] = [];
            groups[d].push(e);
        });
        return groups;
    }, [activeEvents, lang]);

    const currentStatus = useMemo(() => {
        if (!masculine && currentLevel > 0) {
            const conc = currentLevel;
            if (conc > 300) return { label: 'status.level.high', color: 'text-amber-600', bg: 'bg-amber-50', border: 'border-amber-200' };
            if (conc >= 100 && conc <= 200) return { label: 'status.level.mtf', color: 'text-emerald-600', bg: 'bg-emerald-50', border: 'border-emerald-200' };
            if (conc >= 70 && conc <= 300) return { label: 'status.level.luteal', color: 'text-blue-600', bg: 'bg-blue-50', border: 'border-blue-200' };
            if (conc >= 30 && conc < 70) return { label: 'status.level.follicular', color: 'text-indigo-600', bg: 'bg-indigo-50', border: 'border-indigo-200' };
            if (conc >= 8 && conc < 30) return { label: 'status.level.male', color: 'text-gray-600', bg: 'bg-gray-50', border: 'border-gray-200' };
            return { label: 'status.level.low', color: 'text-amber-600', bg: 'bg-amber-50', border: 'border-amber-200' };
        }
        return null;
    }, [currentLevel, masculine]);


    // --- Actions ---
    const addEvent = (e: DoseEvent) => {
        setEvents(prev => [...prev, e]);
    };
    const updateEvent = (e: DoseEvent) => {
        setEvents(prev => prev.map(p => p.id === e.id ? e : p));
    };
    const deleteEvent = (id: string) => {
        showDialog('confirm', t('timeline.delete_confirm'), () => {
            setEvents(prev => prev.filter(e => e.id !== id));
        });
    };
    const clearAllEvents = () => {
        if (!events.length) return;
        showDialog('confirm', t('drawer.clear_confirm'), () => {
            setEvents(prev => prev.filter(e => isTestosterone(e.ester) !== masculine));
        });
    }

    const addLabResult = (res: LabResult) => setLabResults(prev => [...prev, res]);
    const updateLabResult = (res: LabResult) => setLabResults(prev => prev.map(r => r.id === res.id ? res : r));
    const deleteLabResult = (id: string) => {
        showDialog('confirm', t('lab.delete_confirm'), () => {
            setLabResults(prev => prev.filter(r => r.id !== id));
        });
    };
    const clearLabResults = () => {
        if (!labResults.length) return;
        showDialog('confirm', t('lab.clear_confirm'), () => {
            setLabResults(prev => prev.filter(l => isT_LabUnit(l.unit) !== masculine));
        });
    }

    const addTemplate = (template: DoseTemplate) => setDoseTemplates(prev => [...prev, template]);
    const deleteTemplate = (id: string) => setDoseTemplates(prev => prev.filter(t => t.id !== id));

    // --- Protocol actions ---
    const saveProtocol = (protocol: Protocol) => {
        setProtocols(prev => prev.some(p => p.id === protocol.id)
            ? prev.map(p => p.id === protocol.id ? { ...protocol, updatedAt: Date.now() } : p)
            : [...prev, protocol]);
    };
    const deleteProtocol = (id: string) => {
        showDialog('confirm', t('protocol.delete_confirm'), () => {
            setProtocols(prev => prev.filter(p => p.id !== id));
        });
    };
    /** Log every drug in a protocol as its own DoseEvent at `timeH`. */
    const logProtocol = (protocol: Protocol, timeH: number) => {
        if (!Number.isFinite(timeH) || !activeProtocols.includes(protocol)) return;
        const doses = protocolItemsToEvents(protocol, timeH, uuidv4);
        setEvents(prev => [...prev, ...doses]);
        showDialog('alert', t('protocol.logged'));
    };

    const sanitizeImportedEvents = (raw: any): DoseEvent[] => {
        if (!Array.isArray(raw)) throw new Error('Invalid format');
        return raw.map((item: any) => {
            if (!item || typeof item !== 'object') return null;
            const { route, timeH, doseMG, ester, extras } = item;
            if (!Object.values(Route).includes(route)) return null;
            const timeNum = Number(timeH);
            if (!Number.isFinite(timeNum)) return null;
            const doseNum = Number(doseMG);
            if (!Object.values(Ester).includes(ester)) throw new Error('Unknown drug code');
            const sanitizedExtras = (extras && typeof extras === 'object') ? extras : {};
            return {
                id: typeof item.id === 'string' ? item.id : uuidv4(),
                route,
                timeH: timeNum,
                doseMG: Number.isFinite(doseNum) ? doseNum : 0,
                ester,
                protocolId: typeof item.protocolId === 'string' ? item.protocolId : undefined,
                protocolName: typeof item.protocolName === 'string' ? item.protocolName : undefined,
                extras: sanitizedExtras
            } as DoseEvent;
        }).filter((item): item is DoseEvent => item !== null);
    };

    const sanitizeImportedLabResults = (raw: any): LabResult[] => {
        if (!Array.isArray(raw)) return [];
        return raw.map((item: any) => {
            if (!item || typeof item !== 'object') return null;
            const { timeH, concValue, unit } = item;
            const timeNum = Number(timeH);
            const valNum = Number(concValue);
            if (!Number.isFinite(timeNum) || !Number.isFinite(valNum)) return null;
            if (!['pg/ml', 'pmol/l', 'ng/dl', 'nmol/l'].includes(unit)) throw new Error('Unknown lab unit');
            return {
                id: typeof item.id === 'string' ? item.id : uuidv4(),
                timeH: timeNum,
                concValue: valNum,
                unit
            } as LabResult;
        }).filter((item): item is LabResult => item !== null);
    };

    const sanitizeImportedTemplates = (raw: any): DoseTemplate[] => {
        if (!Array.isArray(raw)) return [];
        return raw.map((item: any) => {
            if (!item || typeof item !== 'object') return null;
            const { name, route, ester, doseMG, extras, createdAt } = item;
            if (!Object.values(Route).includes(route)) return null;
            if (!Object.values(Ester).includes(ester)) return null;
            const doseNum = Number(doseMG);
            if (!Number.isFinite(doseNum) || doseNum < 0) return null;
            return {
                id: typeof item.id === 'string' ? item.id : uuidv4(),
                name: typeof name === 'string' ? name : 'Template',
                route,
                ester,
                doseMG: doseNum,
                extras: (extras && typeof extras === 'object') ? extras : {},
                createdAt: Number.isFinite(createdAt) ? createdAt : Date.now()
            } as DoseTemplate;
        }).filter((item): item is DoseTemplate => item !== null);
    };

    const sanitizeImportedProtocols = (raw: any): Protocol[] => {
        if (!Array.isArray(raw)) return [];
        return raw.map((item: any) => {
            if (!item || typeof item !== 'object') return null;
            const { name, items, note, createdAt, updatedAt } = item;
            if (!Array.isArray(items)) return null;
            const cleanItems: ProtocolItem[] = items.map((it: any) => {
                if (!it || typeof it !== 'object') return null;
                const { route, ester, doseMG, extras } = it;
                if (!Object.values(Route).includes(route)) return null;
                if (!Object.values(Ester).includes(ester)) return null;
                const doseNum = Number(doseMG);
                if (!Number.isFinite(doseNum) || doseNum < 0) return null;
                return {
                    id: typeof it.id === 'string' ? it.id : uuidv4(),
                    route,
                    ester,
                    doseMG: doseNum,
                    extras: (extras && typeof extras === 'object') ? extras : {}
                } as ProtocolItem;
            }).filter((it: ProtocolItem | null): it is ProtocolItem => it !== null);
            if (!cleanItems.length || cleanItems.length !== items.length) throw new Error('Incomplete protocol');
            const mode = isTestosterone(cleanItems[0].ester) ? 'transmasc' : 'transfem';
            for (const line of cleanItems) {
                const amount = line.route === Route.patchApply ? line.extras[ExtraKey.releaseRateUGPerDay] ?? line.doseMG : line.doseMG;
                if (line.route === Route.patchRemove || !estersForRoute(line.route, mode).includes(line.ester) || !Number.isFinite(amount) || amount <= 0) {
                    throw new Error('Invalid protocol item');
                }
            }
            return {
                id: typeof item.id === 'string' ? item.id : uuidv4(),
                name: typeof name === 'string' && name.trim() ? name : 'Protocol',
                note: typeof note === 'string' ? note : undefined,
                items: cleanItems,
                createdAt: Number.isFinite(createdAt) ? createdAt : Date.now(),
                updatedAt: Number.isFinite(updatedAt) ? updatedAt : (Number.isFinite(createdAt) ? createdAt : Date.now())
            } as Protocol;
        }).filter((item: Protocol | null): item is Protocol => item !== null);
    };

    const processImportedData = (parsed: any): boolean => {
        try {
            let newEvents: DoseEvent[] = [];
            let newWeight: number | undefined = undefined;
            let newLabs: LabResult[] = [];
            let newTemplates: DoseTemplate[] = [];
            let newProtocols: Protocol[] = [];

            if (Array.isArray(parsed)) {
                newEvents = sanitizeImportedEvents(parsed);
            } else if (typeof parsed === 'object' && parsed !== null) {
                if (Array.isArray(parsed.events)) {
                    newEvents = sanitizeImportedEvents(parsed.events);
                }
                if (typeof parsed.weight === 'number' && parsed.weight > 0) {
                    newWeight = parsed.weight;
                }
                if (Array.isArray(parsed.labResults)) {
                    newLabs = sanitizeImportedLabResults(parsed.labResults);
                }
                if (Array.isArray(parsed.doseTemplates)) {
                    newTemplates = sanitizeImportedTemplates(parsed.doseTemplates);
                }
                if (Array.isArray(parsed.protocols)) {
                    newProtocols = sanitizeImportedProtocols(parsed.protocols);
                }
            }

            if (!newEvents.length && !newWeight && !newLabs.length && !newTemplates.length && !newProtocols.length) throw new Error('No valid entries');

            restoreProfile(parsed);
            if (newEvents.length > 0) setEvents(newEvents);
            if (newWeight !== undefined) setWeight(newWeight);
            if (newLabs.length > 0) setLabResults(newLabs);
            if (newTemplates.length > 0) setDoseTemplates(newTemplates);
            if (newProtocols.length > 0) setProtocols(newProtocols);

            showDialog('alert', t('drawer.import_success'));
            return true;
        } catch (err) {
            console.error(err);
            showDialog('alert', t('drawer.import_error'));
            return false;
        }
    };

    return {
        events, setEvents,
        weight, setWeight,
        labResults, setLabResults,
        doseTemplates, setDoseTemplates,
        protocols, activeProtocols, activeEvents, activeLabs, hrtMode, setHrtMode, birthYear, setBirthYear,
        simulation,
        currentTime,
        calibrationFn,
        currentLevel,
        currentAntiandrogens,
        currentStatus,
        groupedEvents,
        syncStatus,
        addEvent, updateEvent, deleteEvent, clearAllEvents,
        addLabResult, updateLabResult, deleteLabResult, clearLabResults,
        addTemplate, deleteTemplate,
        saveProtocol, deleteProtocol, logProtocol,
        processImportedData
    };
};
