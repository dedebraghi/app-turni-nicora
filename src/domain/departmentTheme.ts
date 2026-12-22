import { Department } from './types';

export interface DepartmentThemeToken {
  /** Soft botanical tinted pill (sfondo pastello caldo + bordo sottile + testo leggibile) */
  pill: string;
  /** Variante compatta per celle tabellone desktop/mobile */
  cell: string;
  /** Pallino indicatore discreto */
  dot: string;
  /** Icona / testo accento */
  accentText: string;
}

const DEFAULT_TOKEN: DepartmentThemeToken = {
  pill: 'bg-nicora-sage-light text-nicora-title border border-nicora-sage-border',
  cell: 'bg-nicora-sage-light/80 border-nicora-sage-border text-nicora-title',
  dot: 'bg-nicora-teal',
  accentText: 'text-nicora-teal',
};

/**
 * Unica fonte di verità cromatica per tutti i reparti Nicora Garden (Desktop + Mobile).
 * Palette botanica/terracotta coerente con l'identità nicoragarden.it (#002f32, #035F64, #ea580c).
 * Vietati colori fuori palette (viola, fucsia fluo, indigo).
 */
export const DEPARTMENT_THEME: Record<Department, DepartmentThemeToken> = {
  Cassa: {
    pill: 'bg-amber-50 text-amber-900 border border-amber-200/90',
    cell: 'bg-amber-50/90 border-amber-200 text-amber-950',
    dot: 'bg-amber-600',
    accentText: 'text-amber-800',
  },
  Fioreria: {
    pill: 'bg-rose-50 text-rose-900 border border-rose-200/90',
    cell: 'bg-rose-50/90 border-rose-200 text-rose-950',
    dot: 'bg-rose-500',
    accentText: 'text-rose-800',
  },
  'Serra Fredda': {
    pill: 'bg-emerald-50 text-emerald-900 border border-emerald-200/90',
    cell: 'bg-emerald-50/90 border-emerald-200 text-emerald-950',
    dot: 'bg-emerald-600',
    accentText: 'text-emerald-800',
  },
  'Serra Calda': {
    pill: 'bg-orange-50 text-orange-900 border border-orange-200/90',
    cell: 'bg-orange-50/90 border-orange-200 text-orange-950',
    dot: 'bg-nicora-orange',
    accentText: 'text-orange-800',
  },
  Emporio: {
    pill: 'bg-teal-50 text-teal-900 border border-teal-200/90',
    cell: 'bg-teal-50/90 border-teal-200 text-teal-950',
    dot: 'bg-teal-700',
    accentText: 'text-teal-800',
  },
  'Area Tecnica': {
    pill: 'bg-slate-100 text-slate-800 border border-slate-200/90',
    cell: 'bg-slate-100/90 border-slate-200 text-slate-900',
    dot: 'bg-slate-600',
    accentText: 'text-slate-700',
  },
  Decor: {
    pill: 'bg-stone-100 text-stone-800 border border-stone-300/80',
    cell: 'bg-stone-100/90 border-stone-300 text-stone-900',
    dot: 'bg-stone-500',
    accentText: 'text-stone-700',
  },
  Natale: {
    pill: 'bg-red-50 text-red-900 border border-red-200/90',
    cell: 'bg-red-50/90 border-red-200 text-red-950',
    dot: 'bg-red-700',
    accentText: 'text-red-800',
  },
};

export function getDepartmentTheme(dept?: string | null): DepartmentThemeToken {
  if (!dept) return DEFAULT_TOKEN;
  return DEPARTMENT_THEME[dept as Department] || DEFAULT_TOKEN;
}

export function getDepartmentPillClass(dept?: string | null): string {
  return getDepartmentTheme(dept).pill;
}

export function getDepartmentCellClass(dept?: string | null): string {
  return getDepartmentTheme(dept).cell;
}

/**
 * Token condivisi per gli stati di assenza / riposo (zero viola).
 */
export const SHIFT_STATUS_THEME = {
  riposo: {
    pill: 'bg-nicora-sage-light text-nicora-muted border border-nicora-sage-border',
    heroBadge: 'bg-white/15 text-emerald-100 border border-white/15',
  },
  ferie: {
    pill: 'bg-sky-50 text-sky-900 border border-sky-200/90',
    heroBadge: 'bg-sky-500/25 text-sky-100 border border-sky-300/30',
  },
  malattia: {
    pill: 'bg-rose-50 text-rose-800 border border-rose-200/90',
    heroBadge: 'bg-rose-500/25 text-rose-100 border border-rose-300/30',
  },
} as const;
