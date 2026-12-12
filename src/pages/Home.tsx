import React from 'react';
import { Info } from 'lucide-react';
import { HRTMode, convertToNgDl, DoseEvent, SimulationResult, LabResult, Ester, ANTIANDROGEN_ESTERS, getAntiandrogenInfo } from '../../logic';
import ResultChart from '../components/ResultChart';
import EstimateInfoModal from '../components/EstimateInfoModal';
import { GlassCard } from '../components/liquid-glass/glass-card';

interface HomeProps {
    hrtMode: HRTMode;
    t: (key: string) => string;
    currentLevel: number;
    currentAntiandrogens: Partial<Record<Ester, number>>;
    currentStatus: { label: string, color: string, bg: string, border: string } | null;
    events: DoseEvent[];
    weight: number;
    setIsWeightModalOpen: (isOpen: boolean) => void;
    simulation: SimulationResult | null;
    labResults: LabResult[];
    onEditEvent: (e: DoseEvent) => void;
    calibrationFn: (timeH: number) => number;
    theme: 'light' | 'dark' | 'system';
}

const Home: React.FC<HomeProps> = ({
    t,
    hrtMode,
    currentLevel,
    currentAntiandrogens,
    currentStatus,
    events,
    weight,
    setIsWeightModalOpen,
    simulation,
    labResults,
    onEditEvent,
    calibrationFn,
    theme
}) => {
    const isT = hrtMode === 'transmasc';
    const isDarkMode = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    const [isEstimateInfoOpen, setIsEstimateInfoOpen] = React.useState(false);

    const aaToShow = React.useMemo(() => {
        if (isT) return [];
        const present = ANTIANDROGEN_ESTERS.filter(ester => events.some(e => e.ester === ester));
        return present.length > 0 ? present : [Ester.CPA];
    }, [events, isT]);

    const totalCards = aaToShow.length + 1;

    const formatAA = (value: number) => {
        if (value >= 100) return value.toFixed(0);
        if (value >= 10) return value.toFixed(1);
        return value.toFixed(2);
    };

    return (
        <>
            {!isT && <EstimateInfoModal isOpen={isEstimateInfoOpen} onClose={() => setIsEstimateInfoOpen(false)} />}
            <header className="relative px-4 md:px-10 pt-4 md:pt-6 pb-2">
                <div className="flex flex-col gap-4">

                    {/* Main Estimate Card — M3 Elevated Card */}
                    <GlassCard key={isDarkMode ? 'glass-dark' : 'glass-light'} live material="clear" className="relative p-5 md:p-6 flex flex-col justify-between h-full transition-all duration-500 overflow-hidden">

                        {/* Status Header */}
                        <div className="mb-4 flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <span className="font-display text-sm font-bold text-[var(--color-m3-on-surface-variant)] dark:text-[var(--color-m3-dark-on-surface-variant)]">
                                    {t('status.estimate')}
                                </span>
                                {!isT && (
                                    <button
                                        onClick={() => setIsEstimateInfoOpen(true)}
                                        className="flex items-center gap-1 px-2.5 py-1 rounded-[var(--radius-full)] bg-[var(--color-m3-accent-container)] dark:bg-rose-900/20 text-[var(--color-m3-on-accent-container)] dark:text-rose-400 text-xs font-bold transition-all m3-state-layer"
                                    >
                                        <Info size={12} strokeWidth={2.5} />
                                        {t('status.read_me')}
                                    </button>
                                )}
                            </div>
                            {!isT && currentStatus && (
                                <div className={`px-3 py-1.5 rounded-[var(--radius-full)] text-[10px] md:text-xs font-bold flex items-center gap-1.5 ${currentStatus.bg} ${currentStatus.color}`}>
                                    <div className={`w-1.5 h-1.5 rounded-full ${currentStatus.color.replace('text-', 'bg-')}`} />
                                    {t(currentStatus.label)}
                                </div>
                            )}
                        </div>

                        {/* Blood Levels Grid */}
                        <div className={`grid grid-cols-2 gap-6 md:gap-8 ${totalCards >= 4 ? 'lg:grid-cols-4' : totalCards === 3 ? 'lg:grid-cols-3' : ''}`}>
                            {/* Primary hormone */}
                            <div className={isT ? 'col-span-2 space-y-2' : 'space-y-2'}>
                                <div className="flex items-center gap-2 text-[var(--color-m3-on-surface-variant)] dark:text-[var(--color-m3-dark-on-surface-variant)]">
                                    <div className={`w-3 h-3 rounded-full shadow-sm ${isT ? 'bg-sky-500' : 'bg-[#f472b6]'}`} />
                                    <span className="font-display font-bold text-xs md:text-sm tracking-tight">{t(isT ? 'hrt.testosterone' : 'label.e2')}</span>
                                </div>
                                <div className="flex flex-wrap items-baseline gap-2">
                                    {currentLevel > 0 || isT ? (
                                        <>
                                            <span className="font-display text-3xl md:text-5xl font-bold text-[var(--color-m3-on-surface)] dark:text-[var(--color-m3-dark-on-surface)] tracking-tighter">
                                                {currentLevel.toFixed(0)}
                                            </span>
                                            <span className="text-xs md:text-sm font-semibold text-[var(--color-m3-on-surface-variant)] dark:text-[var(--color-m3-dark-on-surface-variant)] mb-0.5">{isT ? 'ng/dL' : 'pg/mL'}</span>
                                            {isT && currentLevel > 0 && (
                                                <span className="text-sm font-semibold text-[var(--color-m3-on-surface-variant)] dark:text-[var(--color-m3-dark-on-surface-variant)]">
                                                    ≈ {(currentLevel / convertToNgDl(1, 'nmol/l')).toFixed(1)} nmol/L
                                                </span>
                                            )}
                                        </>
                                    ) : (
                                        <span className="font-display text-3xl md:text-5xl font-bold text-[var(--color-m3-outline-variant)] dark:text-[var(--color-m3-dark-outline-variant)] tracking-tighter">0</span>
                                    )}
                                </div>
                            </div>

                            {/* Antiandrogen Displays */}
                            {aaToShow.map(ester => {
                                const info = getAntiandrogenInfo(ester);
                                if (!info) return null;
                                const value = currentAntiandrogens[ester] ?? 0;
                                return (
                                    <div key={ester} className="space-y-2">
                                        <div className="flex items-center gap-2 text-[var(--color-m3-on-surface-variant)] dark:text-[var(--color-m3-dark-on-surface-variant)]">
                                            <div className="w-3 h-3 rounded-full shadow-sm" style={{ backgroundColor: info.color }} />
                                            <span className="font-display font-bold text-xs md:text-sm tracking-tight">{t(`ester.${ester}`)}</span>
                                        </div>
                                        <div className="flex items-baseline gap-2">
                                            {value > 0 ? (
                                                <>
                                                    <span className="font-display text-3xl md:text-5xl font-bold text-[var(--color-m3-on-surface)] dark:text-[var(--color-m3-dark-on-surface)] tracking-tighter">
                                                        {formatAA(value)}
                                                    </span>
                                                    <span className="text-xs md:text-sm font-semibold text-[var(--color-m3-on-surface-variant)] dark:text-[var(--color-m3-dark-on-surface-variant)] mb-0.5">{info.unit}</span>
                                                </>
                                            ) : (
                                                <span className="font-display text-3xl md:text-5xl font-bold text-[var(--color-m3-outline-variant)] dark:text-[var(--color-m3-dark-outline-variant)] tracking-tighter">--</span>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </GlassCard>
                </div>
            </header>

            <main className="w-full px-4 py-6 md:px-8 md:py-8 pb-32 md:pb-8">
                <ResultChart
                    key={hrtMode}
                    hrtMode={hrtMode}
                    sim={simulation}
                    events={events}
                    onPointClick={onEditEvent}
                    labResults={labResults}
                    calibrationFn={calibrationFn}
                    isDarkMode={isDarkMode}
                />
            </main>
        </>
    );
};

export default Home;
