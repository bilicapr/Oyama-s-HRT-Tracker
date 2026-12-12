import React, { useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { Plus, Trash2, Bookmark, X, Check, Clock } from 'lucide-react';
import { useTranslation } from '../contexts/LanguageContext';
import { useDialog } from '../contexts/DialogContext';
import CustomSelect from './CustomSelect';
import DateTimePicker from './DateTimePicker';
import { getRouteIcon, getEsterIcon, formatTime } from '../utils/helpers';
import { Route, Ester, ExtraKey, HRTMode, Protocol, ProtocolItem, routesForMode, estersForRoute, isRecordOnly } from '../../logic';

interface ProtocolFormProps {
    hrtMode: HRTMode;
    protocolToEdit: Protocol | null;
    onSave: (protocol: Protocol) => void;
    onCancel: () => void;
    isInline?: boolean;
}

// Patch removal is an event, not a drug.
const protocolRoutes = (mode: HRTMode): Route[] => routesForMode(mode).filter(r => r !== Route.patchRemove);

const defaultExtras = (route: Route): ProtocolItem['extras'] => {
    if (route === Route.sublingual) return { [ExtraKey.sublingualTier]: 2 };
    if (route === Route.gel) return { [ExtraKey.gelSite]: 0 };
    return {};
};

export const patchRate = (item: ProtocolItem) =>
    item.route === Route.patchApply ? item.extras?.[ExtraKey.releaseRateUGPerDay] : undefined;

const itemError = (item: ProtocolItem, mode: HRTMode) => {
    if (!protocolRoutes(mode).includes(item.route) || !estersForRoute(item.route, mode).includes(item.ester)) {
        return 'protocol.incompatible';
    }
    const value = patchRate(item) ?? item.doseMG;
    return Number.isFinite(value) && value > 0 ? null : 'error.nonPositive';
};

// Keep partial decimal input intact until save, including leading zeroes.
type DraftItem = ProtocolItem & { amount: string };
const toDraft = (item: ProtocolItem): DraftItem => ({
    ...item,
    amount: String(patchRate(item) ?? item.doseMG)
});

const fromDraft = ({ amount, ...item }: DraftItem): ProtocolItem => {
    if (patchRate(item) !== undefined) {
        return { ...item, doseMG: 0, extras: { ...item.extras, [ExtraKey.releaseRateUGPerDay]: Number(amount) } };
    }
    return { ...item, doseMG: Number(amount) };
};

const newItem = (mode: HRTMode): DraftItem => {
    const routes = protocolRoutes(mode);
    const route = routes.includes(Route.oral) && estersForRoute(Route.oral, mode).includes(Ester.E2)
        ? Route.oral : routes[0];
    const ester = estersForRoute(route, mode)[0];
    return { id: uuidv4(), route, ester, doseMG: 0, amount: '', extras: defaultExtras(route) };
};

const ProtocolForm: React.FC<ProtocolFormProps> = ({
    hrtMode,
    protocolToEdit,
    onSave,
    onCancel,
    isInline = false
}) => {
    const { t } = useTranslation();
    const { showDialog } = useDialog();
    const routes = protocolRoutes(hrtMode);
    const [name, setName] = useState(protocolToEdit?.name ?? '');
    const [note, setNote] = useState(protocolToEdit?.note ?? '');
    const [items, setItems] = useState<DraftItem[]>(() => protocolToEdit?.items.length
        ? protocolToEdit.items.map(toDraft) : [newItem(hrtMode)]);

    const updateItem = (index: number, patch: Partial<DraftItem>) => {
        setItems(prev => prev.map((it, i) => {
            if (i !== index) return it;
            const next = { ...it, ...patch };
            if (next.route !== it.route) {
                const allowed = estersForRoute(next.route, hrtMode);
                if (!allowed.includes(next.ester)) next.ester = allowed[0];
                next.extras = defaultExtras(next.route);
            }
            // Never transfer a dose to a different drug or route.
            if (next.route !== it.route || next.ester !== it.ester) next.amount = '';
            return next;
        }));
    };

    const addItem = () => setItems(prev => [...prev, newItem(hrtMode)]);
    const removeItem = (index: number) => setItems(prev => prev.filter((_, i) => i !== index));

    const handleSave = () => {
        const trimmed = name.trim();
        if (!trimmed) {
            showDialog('alert', t('protocol.name_required'));
            return;
        }
        const drugs = items.map(fromDraft);
        for (const [index, item] of drugs.entries()) {
            const error = itemError(item, hrtMode);
            if (error) {
                showDialog('alert', t('protocol.drug') + ' ' + (index + 1) + ': ' + t(error));
                return;
            }
        }
        const now = Date.now();
        const protocol: Protocol = {
            id: protocolToEdit?.id || uuidv4(),
            name: trimmed,
            note: note.trim() || undefined,
            items: drugs,
            createdAt: protocolToEdit?.createdAt ?? now,
            updatedAt: now
        };
        onSave(protocol);
    };

    return (
        <div className={`flex flex-col bg-[var(--color-m3-surface-container-lowest)] dark:bg-[var(--color-m3-dark-surface-container)] transition-colors duration-300 ${isInline ? 'rounded-[var(--radius-xl)] shadow-[var(--shadow-m3-1)] border border-[var(--color-m3-outline-variant)] dark:border-[var(--color-m3-dark-outline-variant)]' : ''}`}>
            <div className="p-4 border-b border-[var(--color-m3-outline-variant)] dark:border-[var(--color-m3-dark-outline-variant)] flex justify-between items-center bg-[var(--color-m3-surface-container)] dark:bg-[var(--color-m3-dark-surface-container-high)] rounded-t-[var(--radius-xl)]">
                <h3 className="text-sm font-bold text-[var(--color-m3-on-surface)] dark:text-[var(--color-m3-dark-on-surface)] px-2 flex items-center gap-2">
                    <Bookmark size={16} className="text-[var(--color-m3-primary)] dark:text-teal-400" />
                    {protocolToEdit ? t('protocol.edit_title') : t('protocol.add_title')}
                </h3>
                {isInline && (
                    <button
                        onClick={onCancel}
                        className="p-2 rounded-[var(--radius-full)] text-[var(--color-m3-on-surface-variant)] dark:text-[var(--color-m3-dark-on-surface-variant)] hover:bg-[var(--color-m3-surface-container-high)] dark:hover:bg-white/10 transition"
                    >
                        <X size={18} />
                    </button>
                )}
            </div>

            <div className="p-4 space-y-4">
                <div className="space-y-2">
                    <label className="block text-xs font-bold text-[var(--color-m3-on-surface-variant)] dark:text-[var(--color-m3-dark-on-surface-variant)] uppercase tracking-wider pl-1">
                        {t('protocol.name')}
                    </label>
                    <input
                        type="text"
                        value={name}
                        onChange={e => setName(e.target.value)}
                        placeholder={t('protocol.name_placeholder')}
                        className="w-full p-3 border border-[var(--color-m3-outline-variant)] dark:border-[var(--color-m3-dark-outline-variant)] bg-[var(--color-m3-surface-container)] dark:bg-[var(--color-m3-dark-surface-container-high)] text-[var(--color-m3-on-surface)] dark:text-[var(--color-m3-dark-on-surface)] rounded-[var(--radius-md)] focus:ring-2 focus:ring-[var(--color-m3-primary-container)] focus:border-[var(--color-m3-primary)] outline-none placeholder-[var(--color-m3-outline)] text-sm font-medium"
                    />
                </div>

                <div className="space-y-2">
                    <label className="block text-xs font-bold text-[var(--color-m3-on-surface-variant)] dark:text-[var(--color-m3-dark-on-surface-variant)] uppercase tracking-wider pl-1">
                        {t('protocol.note')}
                    </label>
                    <input
                        type="text"
                        value={note}
                        onChange={e => setNote(e.target.value)}
                        placeholder={t('protocol.note_placeholder')}
                        className="w-full p-3 border border-[var(--color-m3-outline-variant)] dark:border-[var(--color-m3-dark-outline-variant)] bg-[var(--color-m3-surface-container)] dark:bg-[var(--color-m3-dark-surface-container-high)] text-[var(--color-m3-on-surface)] dark:text-[var(--color-m3-dark-on-surface)] rounded-[var(--radius-md)] focus:ring-2 focus:ring-[var(--color-m3-primary-container)] focus:border-[var(--color-m3-primary)] outline-none placeholder-[var(--color-m3-outline)] text-sm font-medium"
                    />
                </div>

                <div className="space-y-2">
                    <div className="flex items-center justify-between pl-1">
                        <span className="text-xs font-bold text-[var(--color-m3-on-surface-variant)] dark:text-[var(--color-m3-dark-on-surface-variant)] uppercase tracking-wider">
                            {t('protocol.drugs')}
                        </span>
                        <button
                            onClick={addItem}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--radius-full)] text-xs font-bold text-[var(--color-m3-primary)] dark:text-teal-400 bg-[var(--color-m3-primary-container)]/50 dark:bg-teal-900/30 hover:bg-[var(--color-m3-primary-container)] dark:hover:bg-teal-900/50 transition"
                        >
                            <Plus size={13} strokeWidth={2.5} />
                            {t('protocol.add_drug')}
                        </button>
                    </div>

                    <div className="space-y-3">
                        {items.map((item, index) => {
                            const allowed = routes.includes(item.route) ? estersForRoute(item.route, hrtMode) : [];
                            const byRate = patchRate(item) !== undefined;
                            return (
                                <div
                                    key={item.id}
                                    className="p-3 rounded-[var(--radius-lg)] border border-[var(--color-m3-outline-variant)] dark:border-[var(--color-m3-dark-outline-variant)] bg-[var(--color-m3-surface-container)] dark:bg-[var(--color-m3-dark-surface-container-high)] space-y-3"
                                >
                                    <div className="flex items-center justify-between">
                                        <span className="text-[11px] font-bold text-[var(--color-m3-on-surface-variant)] dark:text-[var(--color-m3-dark-on-surface-variant)] uppercase tracking-wider">
                                            {t('protocol.drug')} {index + 1}
                                        </span>
                                        {items.length > 1 && (
                                            <button
                                                onClick={() => removeItem(index)}
                                                className="p-1.5 rounded-[var(--radius-full)] text-[var(--color-m3-on-surface-variant)] dark:text-[var(--color-m3-dark-on-surface-variant)] hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition"
                                                aria-label={t('protocol.remove_drug')}
                                            >
                                                <Trash2 size={15} />
                                            </button>
                                        )}
                                    </div>

                                    <CustomSelect
                                        value={item.route}
                                        onChange={val => updateItem(index, { route: val as Route })}
                                        options={routes.map(r => ({
                                            value: r,
                                            label: t(`route.${r}`),
                                            icon: getRouteIcon(r)
                                        }))}
                                    />

                                    {!allowed.includes(item.ester) && (
                                        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                                            {t(`ester.${item.ester}`)} · {t(`route.${item.route}`)}: {t('protocol.incompatible')}
                                        </p>
                                    )}
                                    {allowed.length > 0 && (
                                        <CustomSelect
                                            value={item.ester}
                                            onChange={val => updateItem(index, { ester: val as Ester })}
                                            options={allowed.map(e => ({
                                                value: e,
                                                label: t(`ester.${e}`),
                                                icon: getEsterIcon(e)
                                            }))}
                                        />
                                    )}

                                    {isRecordOnly(item.ester) && (
                                        <p className="text-xs text-[var(--color-m3-on-surface-variant)] dark:text-[var(--color-m3-dark-on-surface-variant)]">{t('hrt.record_only')}</p>
                                    )}
                                    {item.route === Route.patchApply && (
                                        <CustomSelect
                                            value={byRate ? 'rate' : 'dose'}
                                            options={[
                                                { value: 'dose', label: t('field.patch_total') },
                                                { value: 'rate', label: t('field.patch_rate') }
                                            ]}
                                            onChange={value => {
                                                if ((value === 'rate') === byRate) return;
                                                const extras = { ...item.extras };
                                                if (value === 'rate') extras[ExtraKey.releaseRateUGPerDay] = 0;
                                                else delete extras[ExtraKey.releaseRateUGPerDay];
                                                updateItem(index, { extras, amount: '' });
                                            }}
                                        />
                                    )}
                                    <div className="space-y-1.5">
                                        <label htmlFor={`protocol-dose-${index}`} className="block text-[11px] font-bold text-[var(--color-m3-on-surface-variant)] dark:text-[var(--color-m3-dark-on-surface-variant)] uppercase tracking-wider">
                                            {t(byRate ? 'field.patch_rate' : 'protocol.dose_mg')}
                                        </label>
                                        <input
                                            id={`protocol-dose-${index}`}
                                            type="number"
                                            inputMode="decimal"
                                            min="0"
                                            step="any"
                                            value={item.amount}
                                            onChange={e => updateItem(index, { amount: e.target.value })}
                                            placeholder="0.0"
                                            className="w-full p-3 bg-[var(--color-m3-surface-container-lowest)] dark:bg-[var(--color-m3-dark-surface-container)] border border-[var(--color-m3-outline-variant)] dark:border-[var(--color-m3-dark-outline-variant)] rounded-[var(--radius-md)] focus:ring-2 focus:ring-[var(--color-m3-primary-container)] focus:border-[var(--color-m3-primary)] outline-none font-mono font-bold text-[var(--color-m3-on-surface)] dark:text-[var(--color-m3-dark-on-surface)]"
                                        />
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </div>

            <div className="px-4 py-3 border-t border-[var(--color-m3-outline-variant)] dark:border-[var(--color-m3-dark-outline-variant)] bg-[var(--color-m3-surface-container)] dark:bg-[var(--color-m3-dark-surface-container-high)] flex justify-end gap-3 rounded-b-[var(--radius-xl)]">
                <button
                    onClick={onCancel}
                    className="px-4 py-2 bg-[var(--color-m3-surface-container-high)] dark:bg-[var(--color-m3-dark-surface-container-highest)] text-[var(--color-m3-on-surface-variant)] dark:text-[var(--color-m3-dark-on-surface-variant)] rounded-[var(--radius-full)] font-bold text-sm hover:bg-[var(--color-m3-surface-container-highest)] transition-colors"
                >
                    {t('btn.cancel')}
                </button>
                <button
                    onClick={handleSave}
                    className="px-5 py-2 bg-[var(--color-m3-primary)] dark:bg-teal-600 text-[var(--color-m3-on-primary)] rounded-[var(--radius-full)] font-bold text-sm shadow-[var(--shadow-m3-1)] transition-colors inline-flex items-center gap-1.5"
                >
                    <Check size={15} strokeWidth={2.5} />
                    {t('btn.save')}
                </button>
            </div>
        </div>
    );
};

interface ProtocolDetailsProps {
    protocol: Protocol;
    hrtMode: HRTMode;
}

export const ProtocolDetails = ({ protocol, hrtMode }: ProtocolDetailsProps) => {
    const { t } = useTranslation();
    if (!protocol.items.length) return <p role="alert">{t('protocol.dose_required')}</p>;
    return (
        <ul className="mt-3 space-y-2 text-xs text-[var(--color-m3-on-surface)] dark:text-[var(--color-m3-dark-on-surface)]">
            {protocol.items.map((item, index) => {
                const rate = patchRate(item);
                const error = itemError(item, hrtMode);
                return (
                    <li key={item.id} className="flex items-center gap-2">
                        <span className="shrink-0">{getRouteIcon(item.route)}</span>
                        <div className="flex-1 min-w-0 break-words">
                            <div className="font-bold">{t(`ester.${item.ester}`)}</div>
                            <span className="text-[var(--color-m3-on-surface-variant)] dark:text-[var(--color-m3-dark-on-surface-variant)]">
                                {t(`route.${item.route}`)}{isRecordOnly(item.ester) && ' · ' + t('hrt.record_only')}
                            </span>
                            {error && <p className="text-red-600 dark:text-red-400">{t('protocol.drug')} {index + 1}: {t(error)}</p>}
                        </div>
                        <bdi className="font-bold text-[var(--color-m3-primary)] dark:text-teal-400">
                            {rate === undefined ? item.doseMG + ' mg' : rate + ' µg/d'}
                        </bdi>
                    </li>
                );
            })}
        </ul>
    );
};

interface ProtocolReviewProps extends ProtocolDetailsProps {
    initialTime?: Date;
    onLogProtocol: (protocol: Protocol, timeH: number) => void;
    onCancel: () => void;
}

export const ProtocolReview = ({ protocol, hrtMode, initialTime, onLogProtocol, onCancel }: ProtocolReviewProps) => {
    const { t, lang } = useTranslation();
    const [time, setTime] = useState(() => new Date(initialTime ?? Date.now()));
    const [picking, setPicking] = useState(false);
    const valid = Number.isFinite(time.getTime()) && protocol.items.length > 0
        && protocol.items.every(item => !itemError(item, hrtMode));

    const confirm = () => {
        if (!valid) return;
        onLogProtocol(protocol, time.getTime() / 3600000);
        onCancel();
    };

    return (
        <div className="space-y-4 text-sm text-[var(--color-m3-on-surface)] dark:text-[var(--color-m3-dark-on-surface)]">
            <ProtocolDetails protocol={protocol} hrtMode={hrtMode} />
            <div>
                <button
                    type="button"
                    onClick={() => setPicking(true)}
                    className="flex w-full flex-wrap items-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-m3-surface-container)] dark:bg-[var(--color-m3-dark-surface-container-high)] p-3 font-medium"
                >
                    <Clock size={16} />
                    <span>{t('field.time')}</span>
                    <bdi className="ms-auto">{time.toLocaleDateString(lang)} {formatTime(time)}</bdi>
                </button>
                <DateTimePicker
                    isOpen={picking}
                    initialDate={time}
                    onClose={() => setPicking(false)}
                    onConfirm={value => {
                        setTime(value);
                        setPicking(false);
                    }}
                />
            </div>
            <div className="flex flex-wrap justify-end gap-2 font-bold">
                <button type="button" onClick={onCancel} className="rounded-[var(--radius-full)] px-4 py-2 hover:bg-black/5 dark:hover:bg-white/10">
                    {t('btn.cancel')}
                </button>
                <button
                    type="button"
                    disabled={!valid}
                    onClick={confirm}
                    className="inline-flex items-center gap-1.5 rounded-[var(--radius-full)] px-4 py-2 bg-[var(--color-m3-primary)] dark:bg-teal-600 text-[var(--color-m3-on-primary)] disabled:opacity-50"
                >
                    <Check size={16} /> {t('protocol.log')} ({protocol.items.length})
                </button>
            </div>
        </div>
    );
};

export default ProtocolForm;
