import React, { useState, useEffect } from 'react';
import DoseForm, { DoseTemplate } from './DoseForm';
import { useEscape } from '../hooks/useEscape';
import type { DoseEvent, HRTMode } from '../../logic';

export type { DoseTemplate };

interface DoseFormModalProps {
    hrtMode: HRTMode;
    isOpen: boolean;
    onClose: () => void;
    eventToEdit?: DoseEvent | null;
    onSave: (event: DoseEvent) => void;
    onDelete: (id: string) => void;
    templates?: DoseTemplate[];
    onSaveTemplate: (template: DoseTemplate) => void;
    onDeleteTemplate: (id: string) => void;
}

const DoseFormModal: React.FC<DoseFormModalProps> = ({
    hrtMode,
    isOpen,
    onClose,
    eventToEdit = null,
    onSave,
    onDelete,
    templates = [],
    onSaveTemplate,
    onDeleteTemplate
}) => {
    const [isVisible, setIsVisible] = useState(false);
    const [isClosing, setIsClosing] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setIsVisible(true);
            setIsClosing(false);
        }
    }, [isOpen]);

    const handleClose = () => {
        setIsClosing(true);
        setTimeout(() => {
            setIsVisible(false);
            setIsClosing(false);
            onClose();
        }, 250);
    };

    useEscape(() => {
        if (!document.querySelector('.z-\\[70\\]')) {
            handleClose();
        }
    }, isOpen);

    const handleSave = (event: DoseEvent) => {
        onSave(event);
        handleClose();
    };

    if (!isVisible && !isOpen) return null;

    return (
        <div className={`fixed inset-0 bg-black/50 backdrop-blur-sm flex items-end md:items-center justify-center z-50 ${isClosing ? 'animate-out fade-out duration-200' : 'animate-in fade-in duration-200'}`}>
            <div className={`bg-[var(--color-m3-surface-container-lowest)] dark:bg-[var(--color-m3-dark-surface-container)] rounded-t-[var(--radius-xl)] md:rounded-[var(--radius-xl)] shadow-[var(--shadow-m3-3)] border border-[var(--color-m3-outline-variant)] dark:border-[var(--color-m3-dark-outline-variant)] w-full max-w-lg md:max-w-xl h-[92vh] md:max-h-[85vh] flex flex-col overflow-hidden transition-colors duration-300 ${isClosing ? 'animate-out slide-out-to-bottom duration-250' : 'animate-in slide-in-from-bottom duration-300'}`}>

                <DoseForm
                    hrtMode={hrtMode}
                    eventToEdit={eventToEdit}
                    onSave={handleSave}
                    onDelete={onDelete}
                    onCancel={handleClose}
                    templates={templates}
                    onSaveTemplate={onSaveTemplate}
                    onDeleteTemplate={onDeleteTemplate}
                    isInline={false}
                />
            </div>
        </div>
    );
};

export default DoseFormModal;
