import React, { useState } from 'react';
import { Bookmark, Plus, Pencil, Play, Trash2, Clock } from 'lucide-react';
import { Protocol, HRTMode } from '../../logic';
import ProtocolForm, { ProtocolDetails, ProtocolReview } from '../components/ProtocolForm';
import { useTranslation } from '../contexts/LanguageContext';
import { formatDate, formatTime } from '../utils/helpers';

interface ProtocolProps {
    hrtMode: HRTMode;
    t: (key: string) => string;
    protocols: Protocol[];
    onSaveProtocol: (protocol: Protocol) => void;
    onDeleteProtocol: (id: string) => void;
    onLogProtocol: (protocol: Protocol, timeH: number) => void;
    currentTime: Date;
}

const ProtocolPage: React.FC<ProtocolProps> = ({
    t,
    hrtMode,
    protocols,
    onSaveProtocol,
    onDeleteProtocol,
    onLogProtocol,
    currentTime
}) => {
    const { lang } = useTranslation();
    const [reviewId, setReviewId] = useState<string | null>(null);
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [editing, setEditing] = useState<Protocol | null>(null);

    const openCreate = () => {
        setReviewId(null);
        setEditing(null);
        setIsFormOpen(true);
    };

    const openEdit = (protocol: Protocol) => {
        setReviewId(null);
        setEditing(protocol);
        setIsFormOpen(true);
    };

    const closeForm = () => {
        setIsFormOpen(false);
        setEditing(null);
    };

    const handleSave = (protocol: Protocol) => {
        onSaveProtocol(protocol);
        closeForm();
    };

    return (
        <div className="relative space-y-6 pt-6 pb-24">
            <div className="px-6 md:px-10">
                <div className="glass-frost-soft w-full p-3.5 rounded-[var(--radius-xl)] bg-[var(--color-m3-surface-container-lowest)] dark:bg-transparent flex items-center justify-between border border-[var(--color-m3-outline-variant)] dark:border-white/10 shadow-[var(--shadow-m3-1)] transition-all duration-300">
                    <h2 className="font-display text-base font-bold text-[var(--color-m3-on-surface)] dark:text-[var(--color-m3-dark-on-surface)] tracking-tight flex items-center gap-2.5">
                        <div className="p-1.5 bg-[var(--color-m3-primary-container)] dark:bg-teal-900/20 rounded-[var(--radius-md)]">
                            <Bookmark size={18} className="text-[var(--color-m3-primary)] dark:text-teal-400" />
                        </div>
                        {t('protocol.title')}
                    </h2>
                    <button
                        aria-label={t(isFormOpen && !editing ? 'btn.cancel' : 'protocol.add_title')}
                        onClick={() => (isFormOpen && !editing ? closeForm() : openCreate())}
                        className={`inline-flex items-center justify-center w-9 h-9 rounded-[var(--radius-lg)] shadow-[var(--shadow-m3-1)] transition-all duration-500 m3-state-layer ${isFormOpen
                            ? 'bg-[var(--color-m3-surface-container-highest)] dark:bg-[var(--color-m3-dark-surface-container-highest)] text-[var(--color-m3-on-surface)] dark:text-[var(--color-m3-dark-on-surface)] rotate-45'
                            : 'bg-[var(--color-m3-primary-container)] dark:bg-teal-900/40 text-[var(--color-m3-primary)] dark:text-teal-400 hover:shadow-[var(--shadow-m3-2)]'
                            }`}
                    >
                        <Plus size={18} strokeWidth={2.5} />
                    </button>
                </div>
            </div>

            {isFormOpen && (
                <div className="mx-6 md:mx-10 mb-6 animate-m3-container">
                    <ProtocolForm
                        key={JSON.stringify([hrtMode, editing?.id])}
                        hrtMode={hrtMode}
                        protocolToEdit={editing}
                        onSave={handleSave}
                        onCancel={closeForm}
                        isInline={true}
                    />
                </div>
            )}

            {protocols.length === 0 ? (
                <div className="mx-6 md:mx-10 text-center py-20 text-[var(--color-m3-on-surface-variant)] dark:text-[var(--color-m3-dark-on-surface-variant)] bg-[var(--color-m3-surface-container-lowest)] dark:bg-[var(--color-m3-dark-surface-container)] rounded-[var(--radius-xl)] border border-dashed border-[var(--color-m3-outline)] dark:border-[var(--color-m3-dark-outline)] transition-colors">
                    <p className="font-semibold">{t('protocol.empty')}</p>
                </div>
            ) : (
                <div className="mx-6 md:mx-10 space-y-3">
                    {protocols
                        .slice()
                        .sort((a, b) => b.updatedAt - a.updatedAt)
                        .map(protocol => (
                            <div
                                key={protocol.id}
                                className="bg-[var(--color-m3-surface-container-lowest)] dark:bg-[var(--color-m3-dark-surface-container)] rounded-[var(--radius-xl)] border border-[var(--color-m3-outline-variant)] dark:border-[var(--color-m3-dark-outline-variant)] p-5 transition-colors duration-300"
                            >
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div className="min-w-0 flex-1 basis-36 break-words">
                                        <div className="flex items-center gap-2 min-w-0">
                                            <Bookmark size={15} className="shrink-0 text-[var(--color-m3-primary)] dark:text-teal-400" />
                                            <h3 className="font-bold text-sm text-[var(--color-m3-on-surface)] dark:text-[var(--color-m3-dark-on-surface)]">
                                                {protocol.name}
                                            </h3>
                                        </div>
                                        {protocol.note && (
                                            <p className="mt-1 text-[11px] text-[var(--color-m3-on-surface-variant)] dark:text-[var(--color-m3-dark-on-surface-variant)]">
                                                {protocol.note}
                                            </p>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                        <button
                                            aria-expanded={reviewId === protocol.id}
                                            onClick={() => setReviewId(reviewId === protocol.id ? null : protocol.id)}
                                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[var(--radius-full)] text-xs font-bold text-[var(--color-m3-on-primary)] bg-[var(--color-m3-primary)] dark:bg-teal-600 hover:opacity-90 transition shadow-[var(--shadow-m3-1)]"
                                        >
                                            <Play size={12} strokeWidth={2.5} />
                                            {t('protocol.use')}
                                        </button>
                                        <button
                                            onClick={() => openEdit(protocol)}
                                            className="p-2 rounded-[var(--radius-full)] text-[var(--color-m3-on-surface-variant)] dark:text-[var(--color-m3-dark-on-surface-variant)] hover:bg-[var(--color-m3-surface-container-high)] dark:hover:bg-white/10 transition"
                                            aria-label={t('btn.edit')}
                                        >
                                            <Pencil size={15} />
                                        </button>
                                        <button
                                            onClick={() => onDeleteProtocol(protocol.id)}
                                            className="p-2 rounded-[var(--radius-full)] text-[var(--color-m3-on-surface-variant)] dark:text-[var(--color-m3-dark-on-surface-variant)] hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition"
                                            aria-label={t('btn.delete')}
                                        >
                                            <Trash2 size={15} />
                                        </button>
                                    </div>
                                </div>

                                {reviewId === protocol.id ? (
                                    <ProtocolReview
                                        protocol={protocol}
                                        hrtMode={hrtMode}
                                        initialTime={currentTime}
                                        onLogProtocol={onLogProtocol}
                                        onCancel={() => setReviewId(null)}
                                    />
                                ) : (
                                    <ProtocolDetails protocol={protocol} hrtMode={hrtMode} />
                                )}

                                <div className="mt-3 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--color-m3-on-surface-variant)] dark:text-[var(--color-m3-dark-on-surface-variant)]">
                                    <Clock size={11} />
                                    {formatDate(new Date(protocol.updatedAt), lang)} {formatTime(new Date(protocol.updatedAt))}
                                </div>
                            </div>
                        ))}
                </div>
            )}
        </div>
    );
};

export default ProtocolPage;
