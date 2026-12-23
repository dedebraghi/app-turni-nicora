import React from 'react';
import { Employee, ShiftRequest } from '../../domain/types';
import {
  ArrowLeftRight,
  Calendar,
  CalendarOff,
  CheckCircle2,
  Clock,
  HeartPulse,
  UserCheck,
  XCircle,
} from 'lucide-react';
import {
  formatRequestPeriodSummary,
  getRequestStatusMeta,
  getRequestTypeMeta,
} from './requestDisplayUtils';

export interface RequestSwapInfo {
  reqDate: string;
  reqDept: string;
  reqHours: string;
  targetDate: string;
  targetDept: string;
  targetHours: string;
}

export interface RequestCardProps {
  req: ShiftRequest;
  requester?: Employee;
  target?: Employee | null;
  swapInfo?: RequestSwapInfo | null;
  isMyReq: boolean;
  isTargetOfReq: boolean;
  isManagerUser: boolean;
  variant: 'mobile' | 'desktop';
  onApproveManager: (id: string) => void;
  onRejectManager: (id: string) => void;
  onAcceptSwap: (id: string) => void;
  onRejectSwap: (id: string) => void;
}

function renderTypeIcon(type: ShiftRequest['type']) {
  switch (type) {
    case 'leave':
      return <CalendarOff size={13} className="shrink-0" />;
    case 'sick':
      return <HeartPulse size={13} className="shrink-0" />;
    case 'swap':
      return <ArrowLeftRight size={13} className="shrink-0" />;
    case 'schedule_change':
      return <Clock size={13} className="shrink-0" />;
  }
}

export const RequestCard: React.FC<RequestCardProps> = ({
  req,
  requester,
  target,
  swapInfo,
  isMyReq,
  isTargetOfReq,
  isManagerUser,
  variant,
  onApproveManager,
  onRejectManager,
  onAcceptSwap,
  onRejectSwap,
}) => {
  const isMobile = variant === 'mobile';
  const isActive = req.status === 'pending' || req.status === 'pending_colleague';
  const typeMeta = getRequestTypeMeta(req.type);
  const statusMeta = getRequestStatusMeta(req, target?.name);
  const period = formatRequestPeriodSummary(req.shiftDate, req.endDate);

  const showManagerActions = isManagerUser && req.status === 'pending';
  const showColleagueActions = isTargetOfReq && req.status === 'pending_colleague';
  const hasActions = showManagerActions || showColleagueActions;

  const containerClass = isActive
    ? `bg-white rounded-2xl border border-nicora-sage-border border-l-4 ${typeMeta.leftBorderClass} shadow-clean`
    : 'bg-white/90 rounded-2xl border border-nicora-sage-border/90 shadow-subtle';

  const paddingClass = isMobile ? 'p-3.5' : 'p-4 sm:p-5';
  const requesterInitials =
    requester?.avatar || requester?.name.slice(0, 2).toUpperCase() || 'NC';
  const showRole = Boolean(requester?.role && !requester?.isOwner);

  return (
    <article className={`${containerClass} ${paddingClass} space-y-3 transition-colors`}>
      {/* Riga 1 — Tipo (in primo piano) + Stato (compatto) */}
      <div className="flex items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold tracking-tight shrink-0 ${typeMeta.pillClass}`}
        >
          {renderTypeIcon(req.type)}
          <span>{isMobile ? typeMeta.shortLabel : typeMeta.label}</span>
          {period.isMultiDay && (
            <span className="opacity-80 font-semibold">· {period.daysCount} gg</span>
          )}
        </span>

        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 max-w-[55%] ${statusMeta.pillClass}`}
        >
          {statusMeta.kind === 'approved' ? (
            <CheckCircle2 size={12} className="shrink-0" />
          ) : statusMeta.kind === 'rejected' ? (
            <XCircle size={12} className="shrink-0" />
          ) : (
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusMeta.dotClass}`} />
          )}
          <span className="truncate">{statusMeta.label}</span>
        </span>
      </div>

      {/* Riga 2 — Chi + Quando raggruppati insieme a sinistra */}
      <div className="flex items-center gap-3 min-w-0">
        <div
          className={`${
            isMobile ? 'w-9 h-9 text-xs' : 'w-10 h-10 text-sm'
          } rounded-full bg-nicora-teal-light text-nicora-teal font-serif font-bold flex items-center justify-center shrink-0`}
        >
          {requesterInitials}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-baseline flex-wrap gap-x-1.5 gap-y-0.5 leading-snug">
            <span
              className={`font-serif font-semibold text-nicora-title truncate ${
                isMobile ? 'text-sm' : 'text-[15px]'
              }`}
            >
              {requester?.name || 'Collaboratore'}
            </span>
            {isMyReq && (
              <span className="text-xs font-sans font-normal text-nicora-muted">(Tu)</span>
            )}
            {showRole && (
              <span className="text-xs font-sans text-nicora-muted">· {requester?.role}</span>
            )}
          </div>

          <div className="mt-0.5 flex items-center flex-wrap gap-1.5 text-xs font-semibold text-neutral-700">
            <Calendar size={13} className="text-nicora-muted shrink-0" />
            <span>{period.label}</span>
            {period.isMultiDay && (
              <span className="bg-nicora-sage-light text-nicora-title border border-nicora-sage-border px-1.5 py-0.5 rounded-md text-[10px] font-bold">
                {period.daysCount} giorni
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Riga 3 — Dettagli specifici per tipologia */}
      {req.type === 'swap' && target && swapInfo && (
        <div className="bg-orange-50/70 border border-orange-200/80 rounded-xl p-2.5 space-y-2 text-xs">
          <div className="flex items-center gap-1.5 text-nicora-orange font-bold text-[11px]">
            <ArrowLeftRight size={13} className="shrink-0" />
            <span>
              Scambio tra <strong>{requester?.name || 'Collaboratore'}</strong> e{' '}
              <strong>{target.name}</strong>
              {isTargetOfReq ? ' (Tu)' : ''}
            </span>
          </div>
          <div
            className={`grid gap-2 pt-1.5 border-t border-orange-200/60 ${
              isMobile ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
            }`}
          >
            <div className="bg-white/85 rounded-lg px-2.5 py-1.5 border border-orange-100 text-[11px] text-neutral-700">
              <div className="text-[10px] uppercase font-bold text-nicora-teal">
                Coperto da {target.name}
              </div>
              <div className="mt-0.5">
                <strong>{swapInfo.reqDate}</strong> · {swapInfo.reqDept} ({swapInfo.reqHours})
              </div>
            </div>
            <div className="bg-white/85 rounded-lg px-2.5 py-1.5 border border-orange-100 text-[11px] text-neutral-700">
              <div className="text-[10px] uppercase font-bold text-nicora-orange">
                Coperto da {requester?.name || 'Collaboratore'}
              </div>
              <div className="mt-0.5">
                <strong>{swapInfo.targetDate}</strong> · {swapInfo.targetDept} ({swapInfo.targetHours})
              </div>
            </div>
          </div>
        </div>
      )}

      {req.type === 'schedule_change' && (
        <div className="bg-amber-50/80 border border-amber-200/80 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs text-amber-950">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <Clock size={13} className="text-amber-700 shrink-0" />
            <span>Orario richiesto</span>
          </span>
          <span className="font-bold text-amber-900 bg-white/80 border border-amber-200/80 px-2 py-0.5 rounded-md">
            {req.requestedStartTime || '09:00'} – {req.requestedEndTime || '18:30'}
          </span>
        </div>
      )}

      {req.type === 'sick' && req.protocolNumber && (
        <div className="bg-rose-50/80 border border-rose-200/80 rounded-xl px-3 py-2 text-xs text-rose-900">
          <span className="font-semibold">Protocollo INPS (PUC):</span>{' '}
          <strong className="tracking-wide">{req.protocolNumber}</strong>
        </div>
      )}

      {/* Riga 4 — Motivazione */}
      {req.reason?.trim() && (
        <blockquote className="border-l-2 border-nicora-sage-border bg-nicora-sage-light/70 rounded-r-xl px-3 py-2 text-xs text-neutral-700 italic leading-relaxed">
          &ldquo;{req.reason.trim()}&rdquo;
        </blockquote>
      )}

      {/* Riga 5 — Note di esito */}
      {req.colleagueNote && (
        <p className="bg-sky-50/80 border border-sky-200/80 rounded-xl px-3 py-2 text-[11px] text-sky-900 leading-relaxed">
          <strong>Risposta collega:</strong> {req.colleagueNote}
        </p>
      )}

      {req.managerNote && (
        <p className="bg-nicora-sage-light/80 border border-nicora-sage-border rounded-xl px-3 py-2 text-[11px] text-neutral-700 leading-relaxed">
          <strong>Nota Direzione:</strong> {req.managerNote}
        </p>
      )}

      {/* Riga 6 — Azioni (solo se azionabile) oppure timestamp discreto */}
      {hasActions ? (
        isMobile ? (
          <div className="space-y-2 pt-2.5 border-t border-nicora-sage-border/70">
            {showColleagueActions && (
              <p className="text-[11px] font-semibold text-amber-900">
                Confermi lo scambio con {requester?.name || 'il collega'}?
              </p>
            )}
            <div className="grid grid-cols-2 gap-2.5">
              {showManagerActions ? (
                <>
                  <button
                    type="button"
                    onClick={() => onRejectManager(req.id)}
                    className="min-h-[44px] bg-white hover:bg-rose-50 active:scale-[0.98] text-rose-700 border border-rose-200 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-all touch-manipulation"
                  >
                    <XCircle size={15} className="shrink-0" />
                    <span>Rifiuta</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onApproveManager(req.id)}
                    className="min-h-[44px] bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white font-bold rounded-xl text-xs shadow-sm flex items-center justify-center gap-1.5 transition-all touch-manipulation"
                  >
                    <CheckCircle2 size={15} className="shrink-0" />
                    <span>Approva</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onRejectSwap(req.id)}
                    className="min-h-[44px] bg-white hover:bg-rose-50 active:scale-[0.98] text-rose-700 border border-rose-200 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-all touch-manipulation"
                  >
                    <XCircle size={15} className="shrink-0" />
                    <span>Rifiuta</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onAcceptSwap(req.id)}
                    className="min-h-[44px] bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white font-bold rounded-xl text-xs shadow-sm flex items-center justify-center gap-1.5 transition-all touch-manipulation"
                  >
                    <UserCheck size={15} className="shrink-0" />
                    <span>Accetta Scambio</span>
                  </button>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3 pt-2.5 border-t border-nicora-sage-border/70 flex-wrap">
            <span className="text-[11px] text-nicora-muted">
              {req.createdAt ? `Inviata: ${req.createdAt}` : ''}
            </span>
            <div className="flex items-center gap-2">
              {showManagerActions ? (
                <>
                  <button
                    type="button"
                    onClick={() => onRejectManager(req.id)}
                    className="min-h-[40px] px-4 bg-white hover:bg-rose-50 active:scale-[0.98] text-rose-700 border border-rose-200 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-all"
                  >
                    <XCircle size={15} className="shrink-0" />
                    <span>Rifiuta</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onApproveManager(req.id)}
                    className="min-h-[40px] px-4 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white font-bold rounded-xl text-xs shadow-sm flex items-center justify-center gap-1.5 transition-all"
                  >
                    <CheckCircle2 size={15} className="shrink-0" />
                    <span>Approva</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onRejectSwap(req.id)}
                    className="min-h-[40px] px-4 bg-white hover:bg-rose-50 active:scale-[0.98] text-rose-700 border border-rose-200 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-all"
                  >
                    <XCircle size={15} className="shrink-0" />
                    <span>Rifiuta</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onAcceptSwap(req.id)}
                    className="min-h-[40px] px-4 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white font-bold rounded-xl text-xs shadow-sm flex items-center justify-center gap-1.5 transition-all"
                  >
                    <UserCheck size={15} className="shrink-0" />
                    <span>Accetta Scambio</span>
                  </button>
                </>
              )}
            </div>
          </div>
        )
      ) : (
        req.createdAt && (
          <div className="pt-1 flex items-center justify-between text-[11px] text-nicora-muted">
            <span>Inviata: {req.createdAt}</span>
          </div>
        )
      )}
    </article>
  );
};
