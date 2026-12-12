import React from 'react';
import { Settings as SettingsIcon, Languages, Palette, Sun, Moon, Monitor, Upload, Download, Copy, Trash2, Info, AlertTriangle, Scale } from 'lucide-react';

const GithubMark = ({ className, size = 18 }: { className?: string; size?: number }) => (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true" className={className}>
        <path d="M12 .5C5.73.5.5 5.73.5 12a11.5 11.5 0 0 0 7.86 10.92c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.53-1.34-1.3-1.7-1.3-1.7-1.06-.72.08-.71.08-.71 1.17.08 1.79 1.2 1.79 1.2 1.04 1.79 2.73 1.27 3.4.97.1-.75.41-1.27.74-1.56-2.55-.29-5.23-1.28-5.23-5.7 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11 11 0 0 1 5.8 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.43-2.69 5.4-5.25 5.69.42.36.79 1.08.79 2.18v3.23c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.73 18.27.5 12 .5Z" />
    </svg>
);
import CustomSelect from '../components/CustomSelect';
import { Lang } from '../i18n/translations';
import { BIRTH_YEAR_MIN, isPlausibleBirthYear } from '../domain/constants';
import { ageModelInfo } from '../domain/features/popPK';
import { DoseEvent, HRTMode } from '../../logic';

interface SettingsProps {
    hrtMode: HRTMode;
    setHrtMode: (mode: HRTMode) => void;
    birthYear: number | null;
    setBirthYear: (year: number | null) => void;
    t: (key: string) => string;
    lang: Lang;
    setLang: (lang: Lang) => void;
    theme: 'light' | 'dark' | 'system';
    setTheme: (theme: 'light' | 'dark' | 'system') => void;
    languageOptions: { value: string; label: string }[];
    setIsImportModalOpen: (isOpen: boolean) => void;
    onSaveDosages: () => void;
    onQuickExport: () => void;
    onClearAllEvents: () => void;
    events: DoseEvent[];
    showDialog: (type: 'alert' | 'confirm', message: string, onConfirm?: () => void) => void;
    setIsDisclaimerOpen: (isOpen: boolean) => void;
    appVersion: string;
    weight: number;
    setIsWeightModalOpen: (isOpen: boolean) => void;
}

const Settings: React.FC<SettingsProps> = ({
    t,
    lang,
    setLang,
    theme,
    setTheme, hrtMode, setHrtMode, birthYear, setBirthYear,
    languageOptions,
    setIsImportModalOpen,
    onSaveDosages,
    onQuickExport,
    onClearAllEvents,
    events,
    showDialog,
    setIsDisclaimerOpen,
    appVersion,
    weight,
    setIsWeightModalOpen,
}) => {
    const [year, setYear] = React.useState(String(birthYear ?? ''));
    React.useEffect(() => setYear(String(birthYear ?? '')), [birthYear]);
    const invalidYear = !!year && !isPlausibleBirthYear(Number(year));
    const age = ageModelInfo(birthYear, Date.now() / 3600000);
    return (
        <div className="relative space-y-5 pt-6 pb-24">
            <div className="px-6 md:px-10">
                <div className="w-full p-5 rounded-[var(--radius-xl)] bg-[var(--color-m3-surface-container-lowest)] dark:bg-[var(--color-m3-dark-surface-container)] flex items-center justify-between border border-[var(--color-m3-outline-variant)] dark:border-[var(--color-m3-dark-outline-variant)] shadow-[var(--shadow-m3-1)] transition-all duration-300 m3-surface-tint">
                    <h2 className="font-display text-xl font-semibold text-[var(--color-m3-on-surface)] dark:text-[var(--color-m3-dark-on-surface)] tracking-tight flex items-center gap-3">
                        <div className="p-2 bg-[var(--color-m3-primary-container)] dark:bg-teal-900/20 rounded-[var(--radius-md)]">
                            <SettingsIcon size={20} className="text-[var(--color-m3-primary)] dark:text-teal-400" />
                        </div>
                        {t('nav.settings')}
                    </h2>
                </div>
            </div>

            {/* General Settings */}
            <div className="space-y-2">
                <h3 className="px-10 text-xs font-bold text-[var(--color-m3-on-surface-variant)] dark:text-[var(--color-m3-dark-on-surface-variant)] uppercase tracking-wider">{t('settings.group.general')}</h3>
                <div className="mx-6 md:mx-10 w-auto p-4 rounded-[var(--radius-xl)] border border-[var(--color-m3-outline-variant)] dark:border-[var(--color-m3-dark-outline-variant)] bg-[var(--color-m3-surface-container-lowest)] dark:bg-[var(--color-m3-dark-surface-container)] space-y-3 transition-colors duration-300">
                    <CustomSelect
                        icon={<Languages className="text-[var(--color-m3-primary)] dark:text-teal-400" size={20} />}
                        label={t('drawer.lang')}
                        value={lang}
                        onChange={(val) => setLang(val as Lang)}
                        options={languageOptions}
                    />

                    <div className="pt-3 border-t border-[var(--color-m3-outline-variant)] dark:border-[var(--color-m3-dark-outline-variant)]">
                        <CustomSelect
                            icon={<Palette className="text-[var(--color-m3-primary)] dark:text-teal-400" size={20} />}
                            label={t('settings.theme')}
                            value={theme}
                            onChange={(val) => setTheme(val as 'light' | 'dark' | 'system')}
                            options={[
                                { value: 'light', label: t('theme.light'), icon: <Sun size={20} className="text-amber-500" /> },
                                { value: 'dark', label: t('theme.dark'), icon: <Moon size={20} className="text-indigo-400" /> },
                                { value: 'system', label: t('theme.system'), icon: <Monitor size={20} className="text-[var(--color-m3-on-surface-variant)]" /> },
                            ]}
                        />
                    </div>

                    <fieldset className="text-sm space-y-2 text-[var(--color-m3-on-surface)] dark:text-[var(--color-m3-dark-on-surface)]">
                        <legend className="font-semibold">{t('hrt.mode')}</legend>
                        <div className="grid grid-cols-2 gap-1 rounded-xl bg-black/5 dark:bg-white/10 p-1">
                            {(['transfem', 'transmasc'] as const).map(mode => (
                                <button key={mode} aria-pressed={hrtMode === mode} onClick={() => setHrtMode(mode)}
                                    className="rounded-lg p-2 text-sm font-medium aria-pressed:bg-[var(--color-m3-primary)] dark:aria-pressed:bg-teal-700 aria-pressed:text-white">
                                    {t('hrt.' + mode)}
                                </button>
                            ))}
                        </div>
                        <p className="text-xs opacity-80">{t('hrt.scope')}</p>
                        <label className="flex gap-3 justify-between items-center pt-2">
                            {t('hrt.birth_year')}
                            <input type="text" inputMode="numeric" maxLength={4} placeholder="YYYY" value={year} aria-invalid={invalidYear}
                                className="w-24 text-center rounded-lg bg-black/5 dark:bg-white/10 p-2 font-mono"
                                onChange={e => {
                                    const value = e.target.value.trim();
                                    setYear(value);
                                    if (!value) setBirthYear(null);
                                    else if (/^\d{4}$/.test(value) && isPlausibleBirthYear(Number(value))) setBirthYear(Number(value));
                                }} />
                        </label>
                        {invalidYear ? <p role="alert" className="text-xs text-red-500">{BIRTH_YEAR_MIN} – {new Date().getFullYear()}</p> :
                            <p className="text-xs opacity-80">{age.ageYears === null ? t('hrt.no_age') : t('hrt.age') + ': ' + Math.max(0, Math.floor(age.ageYears))}</p>}
                        {age.isExtrapolated && <p className="text-xs text-amber-700 dark:text-amber-300">{t('hrt.extrapolated')}</p>}
                    </fieldset>
                    <div className="pt-3 border-t border-[var(--color-m3-outline-variant)] dark:border-[var(--color-m3-dark-outline-variant)]">
                        <button
                            onClick={() => setIsWeightModalOpen(true)}
                            className="w-full flex items-center justify-between group"
                        >
                            <div className="flex items-center gap-3">

                                <span className="font-medium text-[var(--color-m3-on-surface)] dark:text-[var(--color-m3-dark-on-surface)] text-sm">{t('status.weight')}</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="text-sm font-bold text-[var(--color-m3-on-surface)] dark:text-[var(--color-m3-dark-on-surface)]">{weight} kg</span>
                            </div>
                        </button>
                    </div>
                </div>
            </div>

            {/* Data Management */}
            <div className="space-y-2">
                <h3 className="px-10 text-xs font-bold text-[var(--color-m3-on-surface-variant)] dark:text-[var(--color-m3-dark-on-surface-variant)] uppercase tracking-wider">{t('settings.group.data')}</h3>
                <div className="mx-6 md:mx-10 bg-[var(--color-m3-surface-container-lowest)] dark:bg-[var(--color-m3-dark-surface-container)] rounded-[var(--radius-xl)] border border-[var(--color-m3-outline-variant)] dark:border-[var(--color-m3-dark-outline-variant)] divide-y divide-[var(--color-m3-surface-container)] dark:divide-[var(--color-m3-dark-outline-variant)] overflow-hidden transition-colors duration-300">
                    <button
                        onClick={onSaveDosages}
                        className="w-full flex items-center gap-3 px-6 py-4 hover:bg-[var(--color-m3-surface-container-low)] dark:hover:bg-[var(--color-m3-dark-surface-container-high)]/50 transition text-start m3-state-layer"
                    >
                        <div className="p-1.5">
                            <Upload className="text-[var(--color-m3-accent)] dark:text-rose-400" size={18} />
                        </div>
                        <div className="text-start">
                            <p className="font-bold text-[var(--color-m3-on-surface)] dark:text-[var(--color-m3-dark-on-surface)] text-sm">{t('export.title')}</p>
                        </div>
                    </button>

                    <button
                        onClick={() => setIsImportModalOpen(true)}
                        className="w-full flex items-center gap-3 px-6 py-4 hover:bg-[var(--color-m3-surface-container-low)] dark:hover:bg-[var(--color-m3-dark-surface-container-high)]/50 transition text-start m3-state-layer"
                    >
                        <div className="p-1.5">
                            <Download className="text-[var(--color-m3-primary)] dark:text-teal-400" size={18} />
                        </div>
                        <div className="text-start">
                            <p className="font-bold text-[var(--color-m3-on-surface)] dark:text-[var(--color-m3-dark-on-surface)] text-sm">{t('import.title')}</p>
                        </div>
                    </button>

                    <button
                        onClick={onQuickExport}
                        className="w-full flex items-center gap-3 px-6 py-4 hover:bg-[var(--color-m3-surface-container-low)] dark:hover:bg-[var(--color-m3-dark-surface-container-high)]/50 transition text-start m3-state-layer"
                    >
                        <div className="p-1.5">
                            <Copy className="text-blue-500 dark:text-blue-400" size={18} />
                        </div>
                        <div className="text-start">
                            <p className="font-bold text-[var(--color-m3-on-surface)] dark:text-[var(--color-m3-dark-on-surface)] text-sm">{t('drawer.export_quick')}</p>
                        </div>
                    </button>

                    <button
                        onClick={onClearAllEvents}
                        disabled={!events.length}
                        className={`w-full flex items-center gap-3 px-6 py-4 text-start transition m3-state-layer ${events.length ? 'hover:bg-red-50/50 dark:hover:bg-red-900/10' : 'bg-[var(--color-m3-surface-container)] dark:bg-[var(--color-m3-dark-surface-container-high)]/50 cursor-not-allowed opacity-60'}`}
                    >
                        <div className="p-1.5">
                            <Trash2 className="text-red-400" size={18} />
                        </div>
                        <div className="text-start">
                            <p className="font-bold text-[var(--color-m3-on-surface)] dark:text-[var(--color-m3-dark-on-surface)] text-sm">{t('drawer.clear')}</p>
                        </div>
                    </button>
                </div>
            </div>

            {/* About */}
            <div className="space-y-2">
                <h3 className="px-10 text-xs font-bold text-[var(--color-m3-on-surface-variant)] dark:text-[var(--color-m3-dark-on-surface-variant)] uppercase tracking-wider">{t('settings.group.about')}</h3>
                <div className="mx-6 md:mx-10 bg-[var(--color-m3-surface-container-lowest)] dark:bg-[var(--color-m3-dark-surface-container)] rounded-[var(--radius-xl)] border border-[var(--color-m3-outline-variant)] dark:border-[var(--color-m3-dark-outline-variant)] divide-y divide-[var(--color-m3-surface-container)] dark:divide-[var(--color-m3-dark-outline-variant)] overflow-hidden transition-colors duration-300">
                    <button
                        onClick={() => {
                            showDialog('confirm', t('drawer.model_confirm'), () => {
                                window.open('https://mahiro.uk/articles/estrogen-model-summary', '_blank');
                            });
                        }}
                        className="w-full flex items-center gap-3 px-6 py-4 hover:bg-[var(--color-m3-surface-container-low)] dark:hover:bg-[var(--color-m3-dark-surface-container-high)]/50 transition text-start m3-state-layer"
                    >
                        <div className="p-1.5">
                            <Info className="text-violet-500 dark:text-violet-400" size={18} />
                        </div>
                        <div className="text-start">
                            <p className="font-bold text-[var(--color-m3-on-surface)] dark:text-[var(--color-m3-dark-on-surface)] text-sm">{t('drawer.model_title')}</p>
                        </div>
                    </button>

                    <button
                        onClick={() => {
                            showDialog('confirm', t('drawer.github_confirm'), () => {
                                window.open('https://github.com/SmirnovaOyama/Oyama-s-HRT-recorder', '_blank');
                            });
                        }}
                        className="w-full flex items-center gap-3 px-6 py-4 hover:bg-[var(--color-m3-surface-container-low)] dark:hover:bg-[var(--color-m3-dark-surface-container-high)]/50 transition text-start m3-state-layer"
                    >
                        <div className="p-1.5">
                            <GithubMark className="text-[var(--color-m3-on-surface)] dark:text-[var(--color-m3-dark-on-surface)]" size={18} />
                        </div>
                        <div className="text-start">
                            <p className="font-bold text-[var(--color-m3-on-surface)] dark:text-[var(--color-m3-dark-on-surface)] text-sm">{t('drawer.github')}</p>
                        </div>
                    </button>

                    <button
                        onClick={() => setIsDisclaimerOpen(true)}
                        className="w-full flex items-center gap-3 px-6 py-4 hover:bg-[var(--color-m3-surface-container-low)] dark:hover:bg-[var(--color-m3-dark-surface-container-high)]/50 transition text-start m3-state-layer"
                    >
                        <div className="p-1.5">
                            <AlertTriangle className="text-amber-500" size={18} />
                        </div>
                        <div className="text-start">
                            <p className="font-bold text-[var(--color-m3-on-surface)] dark:text-[var(--color-m3-dark-on-surface)] text-sm">{t('drawer.disclaimer')}</p>
                        </div>
                    </button>
                </div>
            </div>

            {/* Version Footer */}
            <div className="pt-4 pb-6 flex justify-center">
                <p className="text-xs font-bold text-[var(--color-m3-outline)] dark:text-[var(--color-m3-dark-outline)]">
                    {appVersion}
                </p>
            </div>
        </div>
    );
};

export default Settings;
