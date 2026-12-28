import React, { useEffect, useState } from 'react';
import { X, XCircle } from 'lucide-react';
import { ShiftRequestType } from '../../domain/types';

export const DEFAULT_REJECTION_NOTE = 'Non conciliabile con il presidio';

export const QUICK_REJECTION_NOTES = [
  'Copertura reparto non sufficiente in quella data',
  'Sovrapposizione con altre ferie già approvate',
  'Periodo di alta stagione / picco di lavoro',
] as const;

export function normalizeRejectionNote(rawNote: string): string {
  const trimmed = rawNote.trim();
  return trimmed.length > 0 ? trimmed : DEFAULT_REJECTION_NOTE;
}

interface RejectRequestModalProps {
  isOpen: boolean;
  requesterName: string;
  requestType: ShiftRequestType;
  onCancel: () => void;
  onConfirm: (note: string) => void;
}

function getTypeShortLabel(type: ShiftRequestType): string {
  switch (type) {
    case 'leave':
      return 'Ferie / Permesso';
    case 'sick':
      return 'Malattia';
    case 'swap':
      return 'Scambio Turno';
    case 'schedule_change':
      return 'Variazione Orario';
  }
}

export const RejectRequestModal: React.FC<RejectRequestModalProps> = ({
  isOpen,
  requesterName,
  requestType,
  onCancel,
  onConfirm,
}) => {
  const [note, setNote] = useState('');

  useEffect(() => {
    if (isOpen) {
      setNote('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirm(normalizeRejectionNote(note));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reject-modal-title"
      data-testid="reject-request-modal"
    >
      <div className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden animate-in slide-in-from-bottom duration-200">
        {/* Header */}
        <div className="bg-nicora-teal-dark text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[10px] uppercase font-bold tracking-wider text-rose-300 block">
              Rifiuto Richiesta · {getTypeShortLabel(requestType)}
            </span>
            <h3 id="reject-modal-title" className="font-serif font-bold text-base leading-tight truncate mt-0.5">
              Rifiuta richiesta di {requesterName}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Chiudi"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors shrink-0"
          >
            <X size={17} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <div>
            <label
              htmlFor="reject-note-input"
              className="block font-semibold text-neutral-700 mb-1.5"
            >
              Nota di spiegazione per {requesterName} (opzionale)
            </label>
            <textarea
              id="reject-note-input"
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={`Es. ${DEFAULT_REJECTION_NOTE}...`}
              className="w-full bg-neutral-50 border border-nicora-sage-border rounded-xl px-3.5 py-2.5 text-xs text-neutral-800 placeholder:text-neutral-400 focus:ring-2 focus:ring-rose-500 focus:outline-none resize-none"
            />
            <p className="text-[11px] text-nicora-muted mt-1">
              Se lasci il campo vuoto verrà salvata la nota predefinita: &ldquo;{DEFAULT_REJECTION_NOTE}&rdquo;.
            </p>
          </div>

          {/* Pillole rapide */}
          <div className="space-y-1.5">
            <span className="block text-[10px] font-bold uppercase tracking-wider text-nicora-muted">
              Risposte rapide
            </span>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_REJECTION_NOTES.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setNote(preset)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors text-left ${
                    note === preset
                      ? 'bg-rose-50 border-rose-300 text-rose-800'
                      : 'bg-neutral-50 hover:bg-neutral-100 border-nicora-sage-border text-neutral-700'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[44px] py-2.5 px-4 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-bold rounded-xl text-xs transition-colors"
            >
              Annulla
            </button>
            <button
              type="submit"
              className="min-h-[44px] py-2.5 px-4 bg-rose-600 hover:bg-rose-700 active:scale-[0.98] text-white font-bold rounded-xl text-xs shadow-sm flex items-center justify-center gap-1.5 transition-all"
            >
              <XCircle size={15} />
              <span>Conferma Rifiuto</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
