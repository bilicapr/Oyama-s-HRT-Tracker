import React, { useState, useEffect, useRef, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useTranslation } from '../contexts/LanguageContext';
import { useEscape } from '../hooks/useEscape';
import { GlassDateReel, type GlassDateReelHandle } from './liquid-glass/glass-date-reel';

interface DateTimePickerProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: (date: Date) => void;
    initialDate?: Date;
    mode?: 'datetime' | 'date' | 'time';
    title?: string;
}

const pad2 = (v: number) => String(v).padStart(2, '0');

/** The picker value in UI SDK's ISO shape, in local time (never UTC-shifted). */
const toPickerValue = (date: Date, mode: 'datetime' | 'date' | 'time') => {
    const day = `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
    const time = `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
    if (mode === 'date') return day;
    if (mode === 'time') return time;
    return `${day}T${time}`;
};

/** Back from the picker's ISO value to a Date, keeping the day for time-only mode. */
const fromPickerValue = (value: string, mode: 'datetime' | 'date' | 'time', fallback: Date) => {
    const [datePart, timePart] = value.split('T');
    if (mode === 'time') {
        const [hours, minutes] = (timePart ?? datePart).split(':').map(Number);
        const next = new Date(fallback);
        next.setHours(hours || 0, minutes || 0, 0, 0);
        return next;
    }
    const [year, month, day] = datePart.split('-').map(Number);
    const next = new Date(fallback);
    next.setFullYear(year, (month || 1) - 1, day || 1);
    if (mode === 'date') {
        next.setHours(0, 0, 0, 0);
        return next;
    }
    const [hours, minutes] = (timePart ?? '00:00').split(':').map(Number);
    next.setHours(hours || 0, minutes || 0, 0, 0);
    return next;
};

const DateTimePicker: React.FC<DateTimePickerProps> = ({
    isOpen,
    onClose,
    onConfirm,
    initialDate,
    mode = 'datetime',
    title
}) => {
    const { t } = useTranslation();
    useEscape(onClose, isOpen);
    const [value, setValue] = useState(() => toPickerValue(initialDate ? new Date(initialDate) : new Date(), mode));
    const containerRef = useRef<HTMLDivElement>(null);
    const reelRef = useRef<GlassDateReelHandle>(null);
    const anchorRef = useRef<HTMLDivElement>(null);
    const [positionStyle, setPositionStyle] = useState<React.CSSProperties>({});
    const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);

    // Reset the reels during the render that opens the popup, before the reel mounts.
    // Doing this in an effect is too late: GlassDateReel only reads `value` when a column
    // is created, so it would keep the previous session's time for the whole popup.
    const [prevOpen, setPrevOpen] = useState(isOpen);
    const [prevMode, setPrevMode] = useState(mode);
    if (isOpen !== prevOpen || mode !== prevMode) {
        const opening = isOpen && !prevOpen;
        setPrevOpen(isOpen);
        setPrevMode(mode);
        if (isOpen && (opening || mode !== prevMode)) {
            const start = initialDate ? new Date(initialDate) : new Date();
            setValue(toPickerValue(start, mode));
        }
    }

    useEffect(() => {
        if (typeof document !== 'undefined') {
            setPortalTarget(document.body);
        }
    }, []);

    useLayoutEffect(() => {
        if (isOpen && anchorRef.current) {
            const updatePosition = () => {
                const isMobile = window.innerWidth < 768;
                if (isMobile) {
                    setPositionStyle({});
                    return;
                }
                const trigger = anchorRef.current?.previousElementSibling;
                if (trigger) {
                    const rect = trigger.getBoundingClientRect();
                    const width = 360;
                    const height = 380;
                    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
                    const below = rect.bottom + 8;
                    const top = below + height > window.innerHeight - 8
                        ? Math.max(8, rect.top - height - 8)
                        : below;
                    setPositionStyle({ top, left, width });
                }
            };
            updatePosition();
            window.addEventListener('resize', updatePosition);
            window.addEventListener('scroll', updatePosition, { capture: true, passive: true });
            return () => {
                window.removeEventListener('resize', updatePosition);
                window.removeEventListener('scroll', updatePosition, { capture: true });
            };
        }
    }, [isOpen]);

    if (!isOpen) return <div ref={anchorRef} className="hidden" />;

    // Fallback: If portal target is not ready yet, return anchor to prevent crash
    if (!portalTarget) return <div ref={anchorRef} className="hidden" />;

    const commit = () => {
        const fallback = initialDate ? new Date(initialDate) : new Date();
        const selection = reelRef.current?.getPendingValue() ?? value;
        onConfirm(fromPickerValue(selection, mode, fallback));
    };

    return (
        <>
            <div ref={anchorRef} className="hidden" />
            {createPortal(
                <>
                    <div
                        aria-hidden
                        onClick={onClose}
                        className="fixed inset-0 z-[60] bg-black/20 dark:bg-black/50 backdrop-blur-[2px] animate-in fade-in duration-200"
                    />
                    <div
                        ref={containerRef}
                        style={typeof window !== 'undefined' && window.innerWidth >= 768 ? positionStyle : undefined}
                        className={`fixed z-[70] glass-frost glass-picker overflow-hidden shadow-[var(--shadow-m3-3)] border border-[var(--color-m3-outline-variant)] dark:border-[var(--color-m3-dark-outline-variant)]
                            ${Object.keys(positionStyle).length > 0
                                ? 'rounded-[var(--radius-xl)] animate-in fade-in slide-in-from-top-2 duration-200'
                                : 'bottom-0 left-0 right-0 w-full rounded-t-[var(--radius-xl)] border-t border-b-0 animate-in slide-in-from-bottom duration-300'
                            }
                        `}
                    >
                        <div className="pt-5 px-5 pb-1 flex items-center justify-between">
                            <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--color-m3-on-surface-variant)] dark:text-[var(--color-m3-dark-on-surface-variant)]">
                                {title || t('field.time')}
                            </span>
                            <button
                                onClick={onClose}
                                aria-label={t('btn.cancel')}
                                className="p-1.5 -mr-1.5 rounded-[var(--radius-full)] text-[var(--color-m3-on-surface-variant)] dark:text-[var(--color-m3-dark-on-surface-variant)] hover:bg-[var(--color-m3-surface-container-high)] dark:hover:bg-white/10 transition"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        <div className="px-3 pb-1 pt-1">
                            <GlassDateReel
                                ref={reelRef}
                                mode={mode}
                                value={value}
                                onValueChange={(next) => {
                                    if (next) setValue(next);
                                }}
                                hourCycle={24}
                                minuteStep={1}
                                intro={false}
                                className="w-full justify-center"
                            />
                        </div>

                        <div className="px-5 pb-5 pt-2 flex gap-3 safe-area-pb">
                            <button
                                onClick={onClose}
                                className="flex-1 py-3.5 bg-[var(--color-m3-surface-container-high)] dark:bg-[var(--color-m3-dark-surface-container-highest)] text-[var(--color-m3-on-surface-variant)] dark:text-[var(--color-m3-dark-on-surface-variant)] font-bold rounded-[var(--radius-full)] hover:bg-[var(--color-m3-surface-container-highest)] transition text-sm flex items-center justify-center gap-2"
                            >
                                <X size={18} />
                                {t('btn.cancel')}
                            </button>
                            <button
                                onClick={commit}
                                className="flex-1 py-3.5 bg-[var(--color-m3-primary)] dark:bg-teal-600 text-[var(--color-m3-on-primary)] font-bold rounded-[var(--radius-full)] transition shadow-[var(--shadow-m3-1)] text-sm"
                            >
                                {t('btn.ok') || 'Confirm'}
                            </button>
                        </div>
                    </div>
                </>,
                portalTarget
            )}
        </>
    );
};

export default DateTimePicker;
