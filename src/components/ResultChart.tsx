import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useTranslation } from '../contexts/LanguageContext';
import { formatDate, formatTime } from '../utils/helpers';
import {
    SimulationResult, DoseEvent, Ester, HRTMode, LabResult, ANTIANDROGEN_ESTERS,
    interpolateConcentration_E2, interpolateConcentration_T, interpolateConcentration_AA,
    isAntiandrogen, isTestosterone, isRecordOnly, getAntiandrogenInfo,
    convertToPgMl, convertToNgDl, isT_LabUnit
} from '../../logic';
import { Activity, RotateCcw, FlaskConical } from 'lucide-react';
import {
    XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine, Area, AreaChart, ComposedChart, Scatter, Brush, Line
} from 'recharts';

const CustomTooltip = ({ active, payload, label, hormoneLabel, unit, color, lang }: any) => {
    if (active && payload && payload.length) {
        // If it's a lab result point
        const data = payload.find((item: any) => item.payload?.isLabResult)?.payload;
        if (data) {
            return (
                <div className="bg-[var(--color-m3-surface-container-lowest)] dark:bg-[var(--color-m3-dark-surface-container)] backdrop-blur-sm px-3 py-2 rounded-[var(--radius-md)] border border-[var(--color-m3-outline-variant)]/30 dark:border-[var(--color-m3-dark-outline-variant)]/30 shadow-[var(--shadow-m3-1)]">
                    <p className="text-[10px] font-medium text-[var(--color-m3-on-surface-variant)] dark:text-[var(--color-m3-dark-on-surface-variant)] mb-0.5 flex items-center gap-1">
                        <FlaskConical size={10} />
                        {formatDate(new Date(label), lang)} {formatTime(new Date(label))}
                    </p>
                    <div className="flex items-baseline gap-1">
                        <span className="text-base font-black text-[var(--color-m3-primary)] dark:text-pink-400 tracking-tight">
                            {data.originalValue}
                        </span>
                        <span className="text-[10px] font-bold text-pink-400 dark:text-pink-600">{data.originalUnit}</span>
                    </div>
                    {(data.originalUnit === 'pmol/l' || data.originalUnit === 'nmol/l') && (
                        <div className="text-[9px] text-gray-400 dark:text-gray-500 mt-0.5">
                            ≈ {data.primary.toFixed(1)} {unit}
                        </div>
                    )}
                </div>
            );
        }

        const dataPoint = payload[0].payload;
        const primary = dataPoint.primary;
        const concAA = dataPoint.aa;

        return (
            <div className="bg-[var(--color-m3-surface-container-lowest)] dark:bg-[var(--color-m3-dark-surface-container)] backdrop-blur-sm px-3 py-2 rounded-[var(--radius-md)] border border-[var(--color-m3-outline-variant)]/30 dark:border-[var(--color-m3-dark-outline-variant)]/30 shadow-[var(--shadow-m3-1)]">
                <p className="text-[10px] font-medium text-[var(--color-m3-on-surface-variant)] dark:text-[var(--color-m3-dark-on-surface-variant)] mb-0.5">
                    {formatDate(new Date(label), lang)} {formatTime(new Date(label))}
                </p>
                {primary !== undefined && primary !== null && (
                    <div className="flex items-baseline gap-1">
                        <span className="text-[9px] font-bold" style={{ color }}>{hormoneLabel}:</span>
                        <span className="text-sm font-black tracking-tight" style={{ color }}>
                            {primary.toFixed(1)}
                        </span>
                        <span className="text-[10px] font-bold" style={{ color }}>{unit}</span>
                    </div>
                )}
                {concAA !== undefined && concAA !== null && dataPoint.aaLabel && (
                    <div className="flex items-baseline gap-1 mt-0.5">
                        <span className="text-[9px] font-bold" style={{ color: dataPoint.aaColor }}>{dataPoint.aaLabel}:</span>
                        <span className="text-sm font-black tracking-tight" style={{ color: dataPoint.aaColor }}>
                            {concAA.toFixed(concAA >= 10 ? 1 : 2)}
                        </span>
                        <span className="text-[10px] font-bold" style={{ color: dataPoint.aaColor }}>{dataPoint.aaUnit}</span>
                    </div>
                )}
            </div>
        );
    }
    return null;
};

interface ResultChartProps {
    hrtMode: HRTMode;
    sim: SimulationResult | null;
    events: DoseEvent[];
    labResults?: LabResult[];
    calibrationFn?: (timeH: number) => number;
    onPointClick: (e: DoseEvent) => void;
    isDarkMode?: boolean;
}

const ResultChart = ({ hrtMode, sim, events, labResults = [], calibrationFn = () => 1, onPointClick, isDarkMode = false }: ResultChartProps) => {
    const { t, lang } = useTranslation();
    const isT = hrtMode === 'transmasc';
    const hormoneLabel = t(isT ? 'hrt.testosterone' : 'label.e2');
    const unit = isT ? 'ng/dL' : 'pg/mL';
    const color = isT ? '#0284c7' : '#ec4899';
    const lineColor = isT ? '#0ea5e9' : '#f472b6';
    const interpolatePrimary = isT ? interpolateConcentration_T : interpolateConcentration_E2;
    const containerRef = useRef<HTMLDivElement>(null);
    const [xDomain, setXDomain] = useState<[number, number] | null>(null);
    const initializedRef = useRef(false);
    const [selectedAA, setSelectedAA] = useState<Ester | null>(null);

    const availableAAs = useMemo(
        () => isT ? [] : ANTIANDROGEN_ESTERS.filter(ester => !isRecordOnly(ester) && events.some(e => e.ester === ester)),
        [events, isT]
    );

    useEffect(() => {
        if (availableAAs.length === 0) {
            if (selectedAA !== null) setSelectedAA(null);
            return;
        }
        if (!selectedAA || !availableAAs.includes(selectedAA)) {
            setSelectedAA(availableAAs[0]);
        }
    }, [availableAAs, selectedAA]);

    const aaInfo = selectedAA ? getAntiandrogenInfo(selectedAA) : undefined;

    const primaryEvents = useMemo(() => events.filter(e =>
        !isRecordOnly(e.ester) && !isAntiandrogen(e.ester) && isTestosterone(e.ester) === isT
    ), [events, isT]);
    const hasPrimaryData = primaryEvents.length > 0;
    const hasAAData = !!selectedAA && !!aaInfo;

    const data = useMemo(() => {
        if (!sim || sim.timeH.length === 0) return [];
        const primarySeries = isT ? sim.concNGdL_T : sim.concPGmL_E2;
        const aaSeries = selectedAA ? sim.concAA?.[selectedAA] : undefined;
        return sim.timeH.map((timeH, i) => {
            const timeMs = timeH * 3600000;
            const primary = primarySeries[i] * calibrationFn(timeH);
            const aa = aaSeries?.[i] ?? 0; // native unit of the selected drug
            return {
                time: timeMs,
                primary,
                aa, // ng/mL or µg/mL for right Y-axis
                aaLabel: selectedAA ? t(`ester.${selectedAA}`) : '',
                aaUnit: aaInfo?.unit ?? '',
                aaColor: aaInfo?.color ?? '#8b5cf6',
                conc: hasPrimaryData ? primary : aa
            };
        });
    }, [sim, calibrationFn, selectedAA, aaInfo, t, isT, hasPrimaryData]);

    const labPoints = useMemo(() => {
        const convert = isT ? convertToNgDl : convertToPgMl;
        return labResults.filter(l => isT_LabUnit(l.unit) === isT).map(l => ({
            time: l.timeH * 3600000,
            primary: convert(l.concValue, l.unit),
            originalValue: l.concValue,
            originalUnit: l.unit,
            isLabResult: true,
            id: l.id
        }));
    }, [labResults, isT]);

    const eventPoints = useMemo(() => {
        if (!sim) return { primaryPoints: [], aaEvents: [] as DoseEvent[] };
        const aaEvents = selectedAA ? events.filter(e => e.ester === selectedAA) : [];
        const primaryPoints = primaryEvents.map(e => {
            const raw = interpolatePrimary(sim, e.timeH);
            return {
                time: e.timeH * 3600000,
                primary: raw !== null && Number.isFinite(raw) ? raw * calibrationFn(e.timeH) : 0,
                aa: 0,
                event: e,
                isEvent: true,
                isAntiandrogenEvent: false
            };
        });

        return { primaryPoints, aaEvents };
    }, [sim, events, primaryEvents, interpolatePrimary, calibrationFn, selectedAA]);

    const aaEventPoints = useMemo(() => {
        if (!sim || !selectedAA || eventPoints.aaEvents.length === 0) return [];

        // Use interpolation to get the exact concentration at the event time
        return eventPoints.aaEvents.map(e => {
            const timeMs = e.timeH * 3600000;
            const concAA = interpolateConcentration_AA(sim, selectedAA, e.timeH);
            const finalAA = (concAA !== null && Number.isFinite(concAA)) ? concAA : 0;

            return {
                time: timeMs,
                aa: finalAA,
                aaLabel: aaInfo ? t(`ester.${selectedAA}`) : '',
                aaUnit: aaInfo?.unit ?? '',
                aaColor: aaInfo?.color ?? '#8b5cf6',
                event: e,
                isEvent: true,
                isAntiandrogenEvent: true
            };
        });
    }, [sim, selectedAA, eventPoints.aaEvents, aaInfo, t]);

    const { minTime, maxTime, now } = useMemo(() => {
        const n = new Date().getTime();
        if (data.length === 0) return { minTime: n, maxTime: n, now: n };
        return {
            minTime: data[0].time,
            maxTime: data[data.length - 1].time,
            now: n
        };
    }, [data]);

    const nowPoint = useMemo(() => {
        if (!sim || data.length === 0) return null;
        const h = now / 3600000;

        const raw = interpolatePrimary(sim, h);
        const concAA = selectedAA ? interpolateConcentration_AA(sim, selectedAA, h) : null;

        const hasPrimary = raw !== null && Number.isFinite(raw);
        const hasAA = concAA !== null && Number.isFinite(concAA);
        if (!hasPrimary && !hasAA) return null;

        const primary = hasPrimary ? raw * calibrationFn(h) : 0;
        const finalAA = hasAA ? concAA : 0;

        return {
            time: now,
            primary,
            aa: finalAA,
            aaLabel: selectedAA ? t(`ester.${selectedAA}`) : '',
            aaUnit: aaInfo?.unit ?? '',
            aaColor: aaInfo?.color ?? '#8b5cf6'
        };
    }, [sim, data, now, interpolatePrimary, calibrationFn, selectedAA, aaInfo, t]);

    // Slider helpers for quick panning (helps mobile users)
    // Initialize view: center on "now" with a reasonable window (e.g. 14 days)
    useEffect(() => {
        if (!initializedRef.current && data.length > 0) {
            const initialWindow = 7 * 24 * 3600 * 1000; // 1 week
            const start = Math.max(minTime, now - initialWindow / 2);
            const end = Math.min(maxTime, start + initialWindow);

            // Adjust if end is clamped
            const finalStart = Math.max(minTime, end - initialWindow);

            setXDomain([finalStart, end]);
            initializedRef.current = true;
        }
    }, [data, minTime, maxTime, now]);

    const clampDomain = (domain: [number, number]): [number, number] => {
        const width = domain[1] - domain[0];
        // Enforce min zoom (e.g. 1 day) and max zoom (total range)
        const MIN_ZOOM = 24 * 3600 * 1000;
        const MAX_ZOOM = Math.max(maxTime - minTime, MIN_ZOOM);

        let newWidth = Math.max(MIN_ZOOM, Math.min(width, MAX_ZOOM));
        let newStart = domain[0];
        let newEnd = newStart + newWidth;

        // Clamp to data bounds
        if (newStart < minTime) {
            newStart = minTime;
            newEnd = newStart + newWidth;
        }
        if (newEnd > maxTime) {
            newEnd = maxTime;
            newStart = newEnd - newWidth;
        }

        return [newStart, newEnd];
    };

    const zoomToDuration = (days: number) => {
        const duration = days * 24 * 3600 * 1000;
        const currentCenter = xDomain ? (xDomain[0] + xDomain[1]) / 2 : now;
        const targetCenter = (now >= minTime && now <= maxTime) ? now : currentCenter;

        const start = targetCenter - duration / 2;
        const end = targetCenter + duration / 2;
        setXDomain(clampDomain([start, end]));
    };

    const findClosestIndex = (time: number) => {
        if (data.length === 0) return 0;
        let low = 0;
        let high = data.length - 1;
        while (high - low > 1) {
            const mid = Math.floor((low + high) / 2);
            if (data[mid].time === time) return mid;
            if (data[mid].time < time) low = mid;
            else high = mid;
        }

        const lowDiff = Math.abs(data[low].time - time);
        const highDiff = Math.abs(data[high].time - time);
        return highDiff < lowDiff ? high : low;
    };

    const brushRange = useMemo(() => {
        if (data.length === 0) return { startIndex: 0, endIndex: 0 };
        const domain = xDomain || [minTime, maxTime];
        const startIndex = findClosestIndex(domain[0]);
        const endIndexRaw = findClosestIndex(domain[1]);
        const endIndex = Math.max(startIndex + 1, endIndexRaw);
        return { startIndex, endIndex: Math.min(data.length - 1, endIndex) };
    }, [data, xDomain, minTime, maxTime]);

    const handleBrushChange = (range: { startIndex?: number; endIndex?: number }) => {
        if (!range || range.startIndex === undefined || range.endIndex === undefined || data.length === 0) return;
        const startIndex = Math.max(0, Math.min(range.startIndex, data.length - 1));
        const endIndex = Math.max(startIndex + 1, Math.min(range.endIndex, data.length - 1));
        const start = data[startIndex].time;
        const end = data[endIndex].time;
        setXDomain(clampDomain([start, end]));
    };

    if (!sim || sim.timeH.length === 0 || (!hasPrimaryData && !availableAAs.length && !labPoints.length)) return (
        <div className="h-72 md:h-96 flex flex-col items-center justify-center text-[var(--color-m3-on-surface-variant)] dark:text-[var(--color-m3-dark-on-surface-variant)] bg-[var(--color-m3-surface-container-lowest)] dark:bg-[var(--color-m3-dark-surface-container)] rounded-[var(--radius-xl)] border border-[var(--color-m3-outline-variant)] dark:border-[var(--color-m3-dark-outline-variant)] shadow-[var(--shadow-m3-1)] p-8 transition-colors duration-300">
            <Activity className="w-12 h-12 mb-4 text-[var(--color-m3-outline-variant)] dark:text-[var(--color-m3-dark-outline-variant)]" strokeWidth={1.5} />
            <p className="text-sm font-medium">{t('timeline.empty')}</p>
        </div>
    );

    return (
        <div className="glass-frost-soft bg-[var(--color-m3-surface-container-lowest)] dark:bg-transparent rounded-[var(--radius-xl)] border border-[var(--color-m3-outline-variant)] dark:border-white/10 relative overflow-hidden flex flex-col transition-colors duration-300 shadow-[var(--shadow-m3-1)]">
            <div className="flex flex-wrap justify-between items-center gap-2 px-4 md:px-6 py-3 md:py-4 border-b border-[var(--color-m3-outline-variant)]/50 dark:border-[var(--color-m3-dark-outline-variant)]/50">
                <h2 className="text-sm md:text-base font-semibold text-[var(--color-m3-on-surface)] dark:text-[var(--color-m3-dark-on-surface)] tracking-tight flex items-center gap-2" style={{ fontFamily: '-apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, sans-serif' }}>
                    <Activity size={20} className="text-pink-400 md:w-5 md:h-5" />
                    {t('chart.title')}
                </h2>

                {availableAAs.length > 1 && (
                    <div className="flex items-center gap-1 flex-wrap">
                        {availableAAs.map(est => {
                            const info = getAntiandrogenInfo(est);
                            if (!info) return null;
                            const active = selectedAA === est;
                            return (
                                <button
                                    key={est}
                                    onClick={() => setSelectedAA(est)}
                                    className={`px-2.5 py-1 rounded-[var(--radius-full)] text-[10px] md:text-xs font-bold border transition-all ${active ? '' : 'border-transparent text-[var(--color-m3-on-surface-variant)] dark:text-[var(--color-m3-dark-on-surface-variant)] hover:bg-[var(--color-m3-surface-container-high)] dark:hover:bg-[var(--color-m3-dark-surface-container-highest)]'}`}
                                    style={active ? { backgroundColor: `${info.color}1a`, color: info.color, borderColor: `${info.color}55` } : undefined}
                                >
                                    {t(`ester.${est}`)}
                                </button>
                            );
                        })}
                    </div>
                )}

                <div className="flex items-center gap-3">
                    <div className="flex bg-[var(--color-m3-surface-container)] dark:bg-[var(--color-m3-dark-surface-container-high)] rounded-[var(--radius-md)] p-1 gap-1 border border-[var(--color-m3-outline-variant)] dark:border-[var(--color-m3-dark-outline-variant)]">
                        <button
                            onClick={() => {
                                zoomToDuration(7);
                            }}
                            className="p-1.5 text-[var(--color-m3-on-surface-variant)] dark:text-[var(--color-m3-dark-on-surface-variant)] rounded-[var(--radius-sm)] hover:bg-[var(--color-m3-surface-container-high)] dark:hover:bg-[var(--color-m3-dark-surface-container-highest)] transition-all"
                        >
                            <RotateCcw size={14} className="md:w-4 md:h-4" />
                        </button>
                    </div>
                </div>
            </div>

            <div
                ref={containerRef}
                className="h-64 md:h-80 lg:h-96 w-full touch-none relative select-none px-2 pb-2">
                {(() => {
                    const factorNow = calibrationFn(now / 3600000);
                    return Math.abs(factorNow - 1) > 0.001 ? (
                        <div className="absolute top-3 left-4 z-10 px-2.5 py-1 rounded-lg border bg-pink-50 dark:bg-pink-900/40 border-pink-200 dark:border-pink-800 shadow-sm backdrop-blur-sm flex items-center gap-1.5 pointer-events-none opacity-90">
                            <FlaskConical size={12} className="text-pink-600 dark:text-pink-400" />
                            <span className="text-[10px] md:text-xs font-bold text-pink-700 dark:text-pink-300">
                                ×{(factorNow ?? 1).toFixed(2)}
                            </span>
                        </div>
                    ) : null;
                })()}
                <ResponsiveContainer width="100%" height="100%">

                    <ComposedChart data={data} margin={{ top: 12, right: 10, bottom: 0, left: 10 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isDarkMode ? '#374151' : '#f2f4f7'} />
                        <XAxis
                            dataKey="time"
                            type="number"
                            domain={xDomain || ['auto', 'auto']}
                            allowDataOverflow={true}
                            tickFormatter={(ms) => formatDate(new Date(ms), lang)}
                            tick={{ fontSize: 10, fill: isDarkMode ? '#9ca3af' : '#9aa3b1', fontWeight: 600 }}
                            minTickGap={48}
                            axisLine={false}
                            tickLine={false}
                            dy={10}
                        />
                        {(hasPrimaryData || labPoints.length > 0) && (
                            <YAxis
                                yAxisId="left"
                                dataKey="primary"
                                tick={{ fontSize: 10, fill: color, fontWeight: 600 }}
                                axisLine={false}
                                tickLine={false}
                                width={50}
                                label={{ value: isT ? `${hormoneLabel} (${unit})` : t('label.e2_unit'), angle: -90, position: 'left', offset: 0, style: { fontSize: 11, fill: color, fontWeight: 700, textAnchor: 'middle' } }}
                            />
                        )}
                        {hasAAData && aaInfo && selectedAA && (
                            <YAxis
                                yAxisId="right"
                                orientation="right"
                                dataKey="aa"
                                tick={{ fontSize: 10, fill: aaInfo.color, fontWeight: 600 }}
                                axisLine={false}
                                tickLine={false}
                                width={50}
                                label={{ value: `${t(`ester.${selectedAA}`)} (${aaInfo.unit})`, angle: 90, position: 'right', offset: 0, style: { fontSize: 11, fill: aaInfo.color, fontWeight: 700, textAnchor: 'middle' } }}
                            />
                        )}
                        <Tooltip
                            content={<CustomTooltip hormoneLabel={hormoneLabel} unit={unit} color={color} lang={lang} />}
                            cursor={{ stroke: lineColor, strokeWidth: 1, strokeDasharray: '4 4' }}
                            trigger="hover"
                        />
                        {(hasPrimaryData || hasAAData) && (
                            <ReferenceLine
                                x={now}
                                stroke={lineColor}
                                strokeDasharray="3 3"
                                strokeWidth={1.2}
                                yAxisId={hasPrimaryData ? 'left' : 'right'}
                                ifOverflow="extendDomain"
                            />
                        )}
                        {hasPrimaryData && (
                            <Line
                                data={data}
                                type="linear"
                                dataKey="primary"
                                yAxisId="left"
                                stroke={lineColor}
                                strokeWidth={2}
                                dot={false}
                                isAnimationActive={false}
                                activeDot={{ r: 6, strokeWidth: 3, stroke: '#fff', fill: color }}
                            />
                        )}
                        {hasAAData && aaInfo && (
                            <Line
                                data={data}
                                type="monotone"
                                dataKey="aa"
                                yAxisId="right"
                                stroke={aaInfo.color}
                                strokeWidth={2}
                                dot={false}
                                isAnimationActive={false}
                                activeDot={{ r: 6, strokeWidth: 3, stroke: '#fff', fill: aaInfo.color }}
                            />
                        )}
                        {/* Primary hormone event points */}
                        {eventPoints.primaryPoints.length > 0 && (
                            <Scatter
                                data={eventPoints.primaryPoints}
                                yAxisId="left"
                                dataKey="primary"
                                isAnimationActive={false}
                                onClick={(entry) => {
                                    if (entry && entry.payload && entry.payload.event) {
                                        onPointClick(entry.payload.event);
                                    }
                                }}
                                shape={({ cx, cy }: any) => (
                                    <g className="cursor-pointer">
                                        <circle cx={cx} cy={cy} r={6} fill="#fff7ed" stroke="#fb923c" strokeWidth={1.6} />
                                        <circle cx={cx} cy={cy} r={3} fill="#f97316" />
                                    </g>
                                )}
                            />
                        )}
                        {/* Antiandrogen Event Points */}
                        {hasAAData && aaInfo && aaEventPoints.length > 0 && (
                            <Scatter
                                data={aaEventPoints}
                                yAxisId="right"
                                dataKey="aa"
                                isAnimationActive={false}
                                onClick={(entry) => {
                                    if (entry && entry.payload && entry.payload.event) {
                                        onPointClick(entry.payload.event);
                                    }
                                }}
                                shape={({ cx, cy }: any) => (
                                    <g className="cursor-pointer">
                                        <circle cx={cx} cy={cy} r={6} fill="#fff" stroke={aaInfo.color} strokeWidth={1.6} />
                                        <circle cx={cx} cy={cy} r={3} fill={aaInfo.color} />
                                    </g>
                                )}
                            />
                        )}
                        {hasPrimaryData && (
                            <Scatter
                                data={nowPoint ? [nowPoint] : []}
                                yAxisId="left"
                                isAnimationActive={false}
                                shape={({ cx, cy, payload }: any) => {
                                    const conc = payload?.primary ?? 0;
                                    const radius = Math.max(4, Math.min(7, 4 + conc / (isT ? 300 : 80)));
                                    return (
                                        <g className="group">
                                            <circle cx={cx} cy={cy} r={1} fill="transparent" />
                                            <circle
                                                cx={cx} cy={cy}
                                                r={radius}
                                                fill="#bfdbfe"
                                                stroke="white"
                                                strokeWidth={1.5}
                                            />
                                        </g>
                                    );
                                }}
                            />
                        )}
                        {hasAAData && aaInfo && (
                            <Scatter
                                data={nowPoint ? [nowPoint] : []}
                                yAxisId="right"
                                isAnimationActive={false}
                                shape={({ cx, cy }: any) => (
                                    <g className="group">
                                        <circle cx={cx} cy={cy} r={1} fill="transparent" />
                                        <circle
                                            cx={cx} cy={cy}
                                            r={5}
                                            fill={aaInfo.color}
                                            stroke="white"
                                            strokeWidth={1.5}
                                        />
                                    </g>
                                )}
                            />
                        )}
                        {labPoints.length > 0 && (
                            <Scatter
                                data={labPoints}
                                yAxisId="left"
                                dataKey="primary"
                                isAnimationActive={false}
                                shape={({ cx, cy }: any) => (
                                    <g>
                                        <circle cx={cx} cy={cy} r={6} fill="#14b8a6" stroke="white" strokeWidth={2} />
                                        <g transform={`translate(${(cx ?? 0) - 6}, ${(cy ?? 0) - 6})`}>
                                            <FlaskConical size={12} color="white" />
                                        </g>
                                    </g>
                                )}
                            />
                        )}
                    </ComposedChart>
                </ResponsiveContainer>
            </div>
            {/* Overview mini-map with draggable handles */}
            {data.length > 1 && (
                <div className="px-3 pb-4 mt-1">
                    <div className="w-full h-16 bg-[var(--color-m3-surface-container)] dark:bg-[var(--color-m3-dark-surface-container-high)] border border-[var(--color-m3-outline-variant)] dark:border-[var(--color-m3-dark-outline-variant)] rounded-[var(--radius-sm)] shadow-inner overflow-hidden transition-colors duration-300">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={data} margin={{ top: 6, right: 8, left: -6, bottom: 6 }}>
                                <defs>
                                    <linearGradient id="overviewConc" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#bfdbfe" stopOpacity={0.28} />
                                        <stop offset="95%" stopColor="#bfdbfe" stopOpacity={0} />
                                    </linearGradient>
                                </defs>
                                <XAxis
                                    dataKey="time"
                                    type="number"
                                    hide
                                    domain={[minTime, maxTime]}
                                />
                                <YAxis dataKey="conc" hide />
                                <Area
                                    type="monotone"
                                    dataKey="conc"
                                    stroke="#bfdbfe"
                                    strokeWidth={1.2}
                                    fill="url(#overviewConc)"
                                    isAnimationActive={false}
                                />
                                <Brush
                                    dataKey="time"
                                    height={22}
                                    stroke={isDarkMode ? "#4b5563" : "#bfdbfe"}
                                    fill={isDarkMode ? "#1f2937" : "#fff"}
                                    startIndex={brushRange.startIndex}
                                    endIndex={brushRange.endIndex}
                                    travellerWidth={10}
                                    tickFormatter={(ms) => formatDate(new Date(ms), lang)}
                                    onChange={handleBrushChange}
                                >
                                    <Area
                                        type="monotone"
                                        dataKey="conc"
                                        stroke="#93c5fd"
                                        fill="#bfdbfe"
                                        fillOpacity={0.15}
                                        isAnimationActive={false}
                                    />
                                </Brush>
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ResultChart;
