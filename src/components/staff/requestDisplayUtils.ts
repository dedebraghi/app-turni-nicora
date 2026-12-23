import { ShiftRequest, ShiftRequestType } from '../../domain/types';
import { countRequestDays, formatItalianDate } from '../../engine/schedulerEngine';

const ITALIAN_WEEKDAYS_SHORT = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'] as const;
const ITALIAN_MONTHS_SHORT = [
  'Gen',
  'Feb',
  'Mar',
  'Apr',
  'Mag',
  'Giu',
  'Lug',
  'Ago',
  'Set',
  'Ott',
  'Nov',
  'Dic',
] as const;

function parseLocalIsoDate(dateStr?: string): Date | null {
  if (!dateStr) return null;
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const parsed = new Date(year, month - 1, day);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

/**
 * Formatta una data YYYY-MM-DD in italiano con giorno della settimana abbreviato,
 * evitando qualsiasi shift di fuso orario UTC. Esempio: "Ven 25 Dic 2026".
 */
export function formatItalianDateWithWeekday(dateStr: string): string {
  const parsed = parseLocalIsoDate(dateStr);
  if (!parsed) {
    return formatItalianDate(dateStr);
  }
  const weekday = ITALIAN_WEEKDAYS_SHORT[parsed.getDay()];
  const day = parsed.getDate();
  const month = ITALIAN_MONTHS_SHORT[parsed.getMonth()];
  const year = parsed.getFullYear();
  return `${weekday} ${day} ${month} ${year}`;
}

export interface RequestPeriodSummary {
  label: string;
  daysCount: number;
  isMultiDay: boolean;
}

/**
 * Restituisce un riepilogo leggibile del periodo richiesto (singolo giorno o intervallo multi-giorno).
 */
export function formatRequestPeriodSummary(
  shiftDate: string,
  endDate?: string
): RequestPeriodSummary {
  if (endDate && endDate > shiftDate) {
    const startParsed = parseLocalIsoDate(shiftDate);
    const endParsed = parseLocalIsoDate(endDate);
    const daysCount = countRequestDays(shiftDate, endDate);

    if (startParsed && endParsed) {
      const startWeekday = ITALIAN_WEEKDAYS_SHORT[startParsed.getDay()];
      const startDay = startParsed.getDate();
      const startMonth = ITALIAN_MONTHS_SHORT[startParsed.getMonth()];
      const startYear = startParsed.getFullYear();

      const endWeekday = ITALIAN_WEEKDAYS_SHORT[endParsed.getDay()];
      const endDay = endParsed.getDate();
      const endMonth = ITALIAN_MONTHS_SHORT[endParsed.getMonth()];
      const endYear = endParsed.getFullYear();

      const label =
        startYear === endYear
          ? `${startWeekday} ${startDay} ${startMonth} → ${endWeekday} ${endDay} ${endMonth} ${endYear}`
          : `${startWeekday} ${startDay} ${startMonth} ${startYear} → ${endWeekday} ${endDay} ${endMonth} ${endYear}`;

      return { label, daysCount, isMultiDay: true };
    }

    return {
      label: `${formatItalianDate(shiftDate)} → ${formatItalianDate(endDate)}`,
      daysCount,
      isMultiDay: true,
    };
  }

  return {
    label: formatItalianDateWithWeekday(shiftDate),
    daysCount: 1,
    isMultiDay: false,
  };
}

/**
 * Suddivide le richieste tra "Da valutare / In corso" e "Storico".
 * Nelle attive mette sempre prima le `pending` (azionabili dalla Direzione)
 * e poi le `pending_colleague`, preservando l'ordine relativo originale.
 */
export function partitionRequests(requests: ShiftRequest[]): {
  active: ShiftRequest[];
  history: ShiftRequest[];
} {
  const pendingManager: ShiftRequest[] = [];
  const pendingColleague: ShiftRequest[] = [];
  const history: ShiftRequest[] = [];

  for (const req of requests) {
    if (req.status === 'pending') {
      pendingManager.push(req);
    } else if (req.status === 'pending_colleague') {
      pendingColleague.push(req);
    } else {
      history.push(req);
    }
  }

  return {
    active: [...pendingManager, ...pendingColleague],
    history,
  };
}

export interface RequestTypeMeta {
  label: string;
  shortLabel: string;
  pillClass: string;
  leftBorderClass: string;
}

const REQUEST_TYPE_META: Record<ShiftRequestType, RequestTypeMeta> = {
  leave: {
    label: 'Ferie / Permesso',
    shortLabel: 'Ferie',
    pillClass: 'bg-sky-50 text-sky-900 border border-sky-200/90',
    leftBorderClass: 'border-l-nicora-teal',
  },
  sick: {
    label: 'Malattia',
    shortLabel: 'Malattia',
    pillClass: 'bg-rose-50 text-rose-800 border border-rose-200/90',
    leftBorderClass: 'border-l-rose-600',
  },
  swap: {
    label: 'Scambio Turno',
    shortLabel: 'Scambio Turno',
    pillClass: 'bg-nicora-orange-light text-nicora-orange border border-nicora-orange-border',
    leftBorderClass: 'border-l-nicora-orange',
  },
  schedule_change: {
    label: 'Variazione Orario',
    shortLabel: 'Orario',
    pillClass: 'bg-amber-50 text-amber-900 border border-amber-200/90',
    leftBorderClass: 'border-l-amber-600',
  },
};

export function getRequestTypeMeta(type: ShiftRequestType): RequestTypeMeta {
  return REQUEST_TYPE_META[type];
}

export interface RequestStatusMeta {
  label: string;
  pillClass: string;
  dotClass?: string;
  kind: 'pending' | 'colleague' | 'approved' | 'rejected';
}

export function getRequestStatusMeta(
  req: ShiftRequest,
  targetName?: string
): RequestStatusMeta {
  if (req.status === 'approved') {
    return {
      label: 'Approvata',
      pillClass: 'bg-emerald-50 text-emerald-800 border border-emerald-200/90',
      kind: 'approved',
    };
  }
  if (req.status === 'rejected') {
    return {
      label: 'Rifiutata',
      pillClass: 'bg-rose-50 text-rose-800 border border-rose-200/90',
      kind: 'rejected',
    };
  }
  if (req.status === 'rejected_colleague') {
    return {
      label: 'Rifiutata collega',
      pillClass: 'bg-neutral-100 text-neutral-600 border border-neutral-200',
      kind: 'rejected',
    };
  }
  if (req.status === 'pending_colleague') {
    return {
      label: targetName ? `Attesa ${targetName}` : 'Attesa collega',
      pillClass: 'bg-orange-50 text-orange-900 border border-orange-200/90',
      dotClass: 'bg-nicora-orange',
      kind: 'colleague',
    };
  }
  if (req.type === 'swap' && req.status === 'pending') {
    return {
      label: 'Pronto · Ok collega',
      pillClass: 'bg-teal-50 text-nicora-teal border border-teal-200/90',
      dotClass: 'bg-nicora-teal',
      kind: 'pending',
    };
  }
  return {
    label: 'In attesa',
    pillClass: 'bg-amber-50 text-amber-900 border border-amber-200/90',
    dotClass: 'bg-amber-500',
    kind: 'pending',
  };
}
