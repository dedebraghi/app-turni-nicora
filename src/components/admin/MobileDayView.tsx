import React, { useState, useEffect, useMemo } from 'react';
import { Department, Employee, LocationId, LocationInfo, Shift, WeekDayMeta } from '../../domain/types';
import { DEPARTMENT_COLORS, getLocationDepartments, normalizeDepartment, SHIFT_COLORS } from '../../domain/rules';
import { getDepartmentTheme, SHIFT_STATUS_THEME } from '../../domain/departmentTheme';
import {
  calculateDayCoverage,
  calculateEmployeeWeeklyHours,
  calculateWeekHourlyCoverage,
  clearLegacyIgnoredAlerts,
  formatItalianDate,
  getIgnoredGapIds,
  ignoreGapId,
  MonthCoverageAnalysis,
  WeekCoverageAnalysis,
} from '../../engine/schedulerEngine';
import { StaffSubstitutionWizard } from './StaffSubstitutionWizard';
import { hasDraftGenerated, isMonthPublished } from '../../services/storageService';
import { MobileHeader } from '../layout/MobileHeader';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  Edit3,
  Flower2,
  Gift,
  Info,
  MapPin,
  Palmtree,
  Receipt,
  Search,
  Send,
  Share2,
  Sparkles,
  ShoppingBag,
  Stethoscope,
  Sun,
  Trash2,
  TreePine,
  Truck,
  Wrench,
  UserSearch,
  Users,
  Zap,
} from 'lucide-react';

interface MobileDayViewProps {
  location: LocationInfo;
  employees: Employee[];
  shifts: Shift[];
  weekDays: WeekDayMeta[];
  selectedDateStr: string;
  onSelectDate: (dateStr: string) => void;
  weekOffset: number;
  onPrevWeek: () => void;
  onNextWeek: () => void;
  isManagerMode: boolean;
  onEditShift: (shift: Shift) => void;
  onOpenGenerateModal?: () => void;
  onOpenExportModal?: () => void;
  onOpenClearModal?: () => void;
  onOpenEmergencyModal?: (shift?: Shift) => void;
  onApplyShift?: (newShift: Shift) => void;
  onPublishMonth?: (locationId: LocationId, year: number, month: number) => Promise<void> | void;
  currentEmployee?: Employee;
  activeLocation?: LocationId;
  onChangeLocation?: (loc: LocationId) => void;
  onLogout?: () => void;
  onSaveEmployee?: (emp: Employee) => void;
  allStoreEmployees?: Employee[];
  monthCoverage?: MonthCoverageAnalysis;
  onJumpToDate?: (dateStr: string) => void;
  ignoredGapIds?: string[];
  onIgnoreGap?: (gapId: string) => void;
  onRefreshShifts?: () => Promise<void> | void;
  onOpenTutorial?: () => void;
  pendingRequestsCount?: number;
  onOpenRequests?: () => void;
}

// Icone e temi per reparto unificati dal token botanico condiviso
const getDeptTheme = (dept: string) => {
  const token = getDepartmentTheme(dept);
  const iconMap: Record<string, React.ElementType> = {
    Cassa: Receipt,
    Fioreria: Flower2,
    Decor: Sparkles,
    'Serra Calda': Sun,
    'Area Tecnica': Wrench,
    Emporio: ShoppingBag,
    Natale: Gift,
    'Serra Fredda': TreePine,
  };
  return {
    bgAvatar: token.pill.split(' ')[0] || 'bg-nicora-sage-light',
    textAvatar: token.accentText,
    icon: iconMap[dept] || TreePine,
    badgeBg: token.pill,
  };
};

export const MobileDayView: React.FC<MobileDayViewProps> = ({
  location,
  employees,
  shifts,
  weekDays,
  selectedDateStr,
  onSelectDate,
  weekOffset,
  onPrevWeek,
  onNextWeek,
  isManagerMode,
  onEditShift,
  onOpenGenerateModal,
  onOpenExportModal,
  onOpenClearModal,
  onOpenEmergencyModal,
  onApplyShift,
  onPublishMonth,
  currentEmployee,
  activeLocation = location.id,
  onChangeLocation,
  onLogout,
  onSaveEmployee,
  allStoreEmployees = employees,
  monthCoverage,
  onJumpToDate,
  ignoredGapIds: propIgnoredGapIds,
  onIgnoreGap: propOnIgnoreGap,
  onRefreshShifts,
  onOpenTutorial,
  pendingRequestsCount = 0,
  onOpenRequests,
}) => {
  const [selectedDeptFilter, setSelectedDeptFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isWizardOpen, setIsWizardOpen] = useState(false);

  const selectedDayMeta = weekDays.find((d) => d.dateStr === selectedDateStr) || weekDays[0];

  const viewParts = selectedDateStr.split('-');
  const viewYear = parseInt(viewParts[0], 10);
  const viewMonth = parseInt(viewParts[1], 10);
  const viewMonthPrefix = `${viewYear}-${String(viewMonth).padStart(2, '0')}-`;
  const viewMonthShiftsCount = shifts.filter(
    (s) => s.locationId === activeLocation && s.date.startsWith(viewMonthPrefix)
  ).length;
  const weekDateSet = useMemo(() => new Set(weekDays.map((d) => d.dateStr)), [weekDays]);
  const weekShiftsCount = shifts.filter(
    (s) => s.locationId === activeLocation && weekDateSet.has(s.date)
  ).length;
  const isEmptyPeriod = viewMonthShiftsCount === 0 && weekShiftsCount === 0;
  const isViewMonthDraft = hasDraftGenerated(activeLocation, viewYear, viewMonth) && viewMonthShiftsCount > 0;
  const isViewMonthPublished = isMonthPublished(activeLocation, viewYear, viewMonth);
  const hasUnpublishedDraftInView = !isEmptyPeriod && isViewMonthDraft && !isViewMonthPublished;
  const [isPublishing, setIsPublishing] = useState<boolean>(false);

  const handlePublish = async () => {
    if (!onPublishMonth || isPublishing) return;
    setIsPublishing(true);
    try {
      await onPublishMonth(activeLocation, viewYear, viewMonth);
    } finally {
      setIsPublishing(false);
    }
  };

  // Gestione stato "Ignora" puntuale per singola scopertura (sede + giorno + reparto + orario)
  const [localIgnoredGapIds, setLocalIgnoredGapIds] = useState<string[]>(() => {
    clearLegacyIgnoredAlerts();
    return getIgnoredGapIds();
  });
  const ignoredGapIds = propIgnoredGapIds ?? localIgnoredGapIds;

  const handleIgnoreGap = (gapId: string) => {
    if (propOnIgnoreGap) {
      propOnIgnoreGap(gapId);
    } else {
      ignoreGapId(gapId);
      setLocalIgnoredGapIds(getIgnoredGapIds());
    }
  };

  const hasGapsInPrevWeeks = useMemo(() => {
    if (isEmptyPeriod || !monthCoverage || monthCoverage.totalGapsCount === 0) return false;
    const currentWeekStart = weekDays[0]?.dateStr || '';
    return monthCoverage.allGaps.some((g) => g.dateStr < currentWeekStart);
  }, [isEmptyPeriod, monthCoverage, weekDays]);

  const hasGapsInNextWeeks = useMemo(() => {
    if (isEmptyPeriod || !monthCoverage || monthCoverage.totalGapsCount === 0) return false;
    const currentWeekEnd = weekDays[weekDays.length - 1]?.dateStr || '';
    return monthCoverage.allGaps.some((g) => g.dateStr > currentWeekEnd);
  }, [isEmptyPeriod, monthCoverage, weekDays]);

  // Turni della settimana correntemente visualizzata (per calcolo monte ore settimanale)
  const currentWeekShifts = useMemo(() => {
    const weekSet = new Set(weekDays.map((d) => d.dateStr));
    return shifts.filter((s) => weekSet.has(s.date));
  }, [weekDays, shifts]);

  // Analisi completa delle scoperture della settimana (sia critiche che orarie parziali) per la sede attiva
  const weekAnalysis: WeekCoverageAnalysis = calculateWeekHourlyCoverage(
    weekDays,
    shifts,
    'standard',
    activeLocation,
    (allStoreEmployees || employees).filter((e) => !e.isOwner)
  );

  // Filtra i gap rimuovendo quelli ignorati e mostrando solo se esistono davvero turni generati in questa settimana/mese
  const activeGaps =
    isEmptyPeriod || weekShiftsCount === 0
      ? []
      : weekAnalysis.weekGaps.filter((g) => {
          if (ignoredGapIds.includes(g.id)) return false;
          const parts = g.dateStr.split('-');
          const gYear = parseInt(parts[0], 10);
          const gMonth = parseInt(parts[1], 10);
          const gPrefix = `${gYear}-${String(gMonth).padStart(2, '0')}-`;
          const hasRealShifts = shifts.some((s) => s.locationId === activeLocation && s.date.startsWith(gPrefix));
          return hasRealShifts && hasDraftGenerated(activeLocation, gYear, gMonth);
        });
  const hasActiveCritical = activeGaps.some((g) => g.severity === 'critical');
  const hasActivePartial = activeGaps.some((g) => g.severity === 'partial');
  const currentGap = activeGaps[0];

  // Turni del giorno selezionato
  const dayShifts = shifts.filter((s) => s.date === selectedDayMeta.dateStr);
  const storeShiftsCount = shifts.filter((s) => s.locationId === location.id).length;

  // Turni lavorativi effettivi del giorno corrente
  const workingShifts = dayShifts.filter(
    (s) => s.type !== 'riposo' && s.type !== 'ferie' && s.type !== 'malattia'
  );

  // Calcolo conteggi per ciascun reparto per il giorno selezionato
  const getDeptWorkingCount = (dept: string) => {
    if (dept === 'all') {
      return workingShifts.length;
    }
    return workingShifts.filter((s) => {
      const emp = employees.find((e) => e.id === s.employeeId);
      const effectiveDept = s.department || emp?.role;
      return (
        effectiveDept === dept ||
        (dept === 'Cassa' && (s.department === 'Cassa' || s.areaNote?.toLowerCase().includes('cassa')))
      );
    }).length;
  };

  // Filtraggio collaboratori
  const filteredEmployees = employees.filter((emp) => {
    if (emp.isActive === false || emp.isOwner) return false;
    const shift = dayShifts.find((s) => s.employeeId === emp.id);
    const isWorking = shift && shift.type !== 'riposo' && shift.type !== 'ferie' && shift.type !== 'malattia';
    const effectiveDept = shift?.department || emp.role;

    // Filtro per testo ricerca
    const matchesSearch =
      emp.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      emp.role.toLowerCase().includes(searchQuery.toLowerCase()) ||
      Boolean(shift?.areaNote && shift.areaNote.toLowerCase().includes(searchQuery.toLowerCase()));

    if (!matchesSearch) return false;

    // Filtro per reparto
    if (selectedDeptFilter === 'all') {
      return true;
    }

    // Se è selezionato un reparto specifico (es. Cassa):
    // Mostra SOLO chi lavora effettivamente in quel reparto nel giorno selezionato!
    if (!isWorking) return false;

    const isAssignedToDept =
      effectiveDept === selectedDeptFilter ||
      (selectedDeptFilter === 'Cassa' && (shift?.department === 'Cassa' || shift?.areaNote?.toLowerCase().includes('cassa')));

    return isAssignedToDept;
  });

  // Ordinamento: chi lavora prima (Cassa, poi altri reparti), poi riposo e assenze
  const sortedEmployees = [...filteredEmployees].sort((a, b) => {
    const shiftA = dayShifts.find((s) => s.employeeId === a.id);
    const shiftB = dayShifts.find((s) => s.employeeId === b.id);

    const isOffA = !shiftA || shiftA.type === 'riposo' || shiftA.type === 'ferie' || shiftA.type === 'malattia';
    const isOffB = !shiftB || shiftB.type === 'riposo' || shiftB.type === 'ferie' || shiftB.type === 'malattia';

    if (!isOffA && isOffB) return -1;
    if (isOffA && !isOffB) return 1;

    if (!isOffA && !isOffB) {
      const isCassaA = shiftA?.department === 'Cassa' || shiftA?.areaNote?.toLowerCase().includes('cassa');
      const isCassaB = shiftB?.department === 'Cassa' || shiftB?.areaNote?.toLowerCase().includes('cassa');
      if (isCassaA && !isCassaB) return -1;
      if (!isCassaA && isCassaB) return 1;
    }

    return a.name.localeCompare(b.name);
  });

  const gazzadaStaffCount = allStoreEmployees.filter((e) => e.locationId === 'gazzada' && e.isActive !== false).length || 10;
  const vareseStaffCount = allStoreEmployees.filter((e) => e.locationId === 'varese' && e.isActive !== false).length || 16;

  // Formattazione intervallo settimana (es. "Dom 20 — Sab 26 Ott")
  const startDay = weekDays[0];
  const endDay = weekDays[6];
  const endDayDate = new Date(`${endDay.dateStr}T12:00:00`);
  const monthName = endDayDate.toLocaleDateString('it-IT', { month: 'short' });
  const dateRangeLabel = `${startDay.dayShort} ${startDay.dayNum} — ${endDay.dayShort} ${endDay.dayNum} ${monthName}`;

  const monthNameFull = new Date(viewYear, viewMonth - 1, 1).toLocaleDateString('it-IT', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="relative min-h-screen bg-nicora-bg">
      {/* 1. HEADER MOBILE UNIFICATO */}
      <MobileHeader
        title="Tabellone"
        employee={currentEmployee}
        activeLocation={activeLocation}
        onChangeLocation={onChangeLocation}
        gazzadaStaffCount={gazzadaStaffCount}
        vareseStaffCount={vareseStaffCount}
        onLogout={onLogout}
        onSaveEmployee={onSaveEmployee}
        onRefreshShifts={onRefreshShifts}
        onOpenTutorial={onOpenTutorial}
      />

      {/* 2. CORPO PRINCIPALE (padding coerente con header 1 riga + floating dock) */}
      <div className="pt-[calc(4.25rem+env(safe-area-inset-top,0px))] px-3.5 pb-[calc(6.75rem+env(safe-area-inset-bottom,0px))] space-y-3.5">

        {/* --- AVVISO COMPATTO RICHIESTE IN SOSPESO (Mobile Admin -> apre scheda Richieste) --- */}
        {isManagerMode && pendingRequestsCount > 0 && onOpenRequests && (
          <button
            type="button"
            data-testid="pending-requests-banner"
            onClick={onOpenRequests}
            className="w-full bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-300/90 rounded-2xl p-3 flex items-center justify-between gap-2.5 shadow-clean active:scale-[0.99] transition-all text-left touch-manipulation"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-7 h-7 rounded-full bg-nicora-orange text-white flex items-center justify-center text-xs font-bold shadow-sm shrink-0">
                {pendingRequestsCount}
              </span>
              <div className="min-w-0">
                <span className="block text-xs font-bold text-amber-950 truncate">
                  {pendingRequestsCount === 1
                    ? '1 richiesta in sospeso'
                    : `${pendingRequestsCount} richieste in sospeso`}
                </span>
                <span className="block text-[11px] text-amber-800 truncate">
                  Apri Richieste &amp; Ferie per gestirle
                </span>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/90 border border-amber-200 text-[11px] font-bold text-nicora-orange shrink-0">
              <span>Gestisci</span>
              <ArrowRight size={12} />
            </span>
          </button>
        )}
        
        {/* --- SCHEDA SEDE & SELETTORE PERIODO (Ispirata a Stitch) --- */}
        <div className="flex flex-col bg-white rounded-2xl p-3.5 border border-nicora-sage-border shadow-clean space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 min-w-0">
              <Calendar size={18} className="text-nicora-orange flex-shrink-0" />
              <span className="font-serif font-bold text-base text-nicora-title truncate">
                {dateRangeLabel}
              </span>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-nicora-orange-light text-nicora-orange border border-nicora-orange-border text-[10px] font-bold uppercase tracking-wider flex-shrink-0">
              {weekOffset === 0 ? 'Settimana Attuale' : weekOffset === 1 ? 'Prossima Settimana' : `Offset ${weekOffset > 0 ? '+' : ''}${weekOffset} sett.`}
            </span>
          </div>

          <div className="flex items-center justify-between text-neutral-500 pt-0.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-nicora-teal min-w-0">
              <MapPin size={14} className="text-emerald-700 flex-shrink-0" />
              <span className="truncate">{location.name}</span>
              <span className="text-neutral-300">•</span>
              <span className="text-neutral-600 font-normal whitespace-nowrap">{employees.length} Collaboratori</span>
            </div>
            <div className="flex items-center gap-1 flex-shrink-0">
              <button
                onClick={onPrevWeek}
                aria-label="Settimana precedente"
                className="relative w-8 h-8 rounded-xl bg-neutral-100 flex items-center justify-center text-neutral-700 active:scale-95 transition-transform hover:bg-neutral-200"
              >
                <ChevronLeft size={16} />
                {hasGapsInPrevWeeks && (
                  <span
                    className="absolute -top-0.5 -left-0.5 w-2.5 h-2.5 rounded-full bg-rose-500 border border-white"
                    title="Ci sono criticità nelle settimane precedenti"
                  />
                )}
              </button>
              <button
                onClick={onNextWeek}
                aria-label="Settimana successiva"
                className="relative w-8 h-8 rounded-xl bg-neutral-100 flex items-center justify-center text-neutral-700 active:scale-95 transition-transform hover:bg-neutral-200"
              >
                <ChevronRight size={16} />
                {hasGapsInNextWeeks && (
                  <span
                    className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-rose-500 border border-white"
                    title="Ci sono criticità nelle settimane successive"
                  />
                )}
              </button>
            </div>
          </div>
        </div>

        {/* --- EMPTY STATE PULITO QUANDO IL MESE NON HA TURNI --- */}
        {isEmptyPeriod ? (
          <div className="bg-white rounded-2xl border border-nicora-sage-border shadow-clean p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-nicora-teal-light text-nicora-teal mx-auto flex items-center justify-center">
              <CalendarPlus size={22} />
            </div>
            <div className="space-y-1">
              <h3 className="font-serif text-lg font-bold text-nicora-title">
                Nessun turno per {monthNameFull}
              </h3>
              <p className="text-xs text-nicora-muted leading-relaxed max-w-xs mx-auto">
                {isManagerMode
                  ? `I turni della sede di ${location.shortName} non sono ancora stati generati per questo mese.`
                  : `I turni di ${location.shortName} per questo mese non sono ancora stati pubblicati dalla direzione.`}
              </p>
            </div>
            {isManagerMode && onOpenGenerateModal && (
              <button
                type="button"
                onClick={onOpenGenerateModal}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-nicora-orange hover:bg-nicora-orange-hover text-white shadow-sm font-bold text-xs active:scale-[0.98] transition-all cursor-pointer"
              >
                <Zap size={15} />
                <span>Genera turni del mese</span>
              </button>
            )}
          </div>
        ) : (
        <>
        {/* --- BANNER BOZZA NON PUBBLICATA (Mobile Admin) --- */}
        {isManagerMode && hasUnpublishedDraftInView && onPublishMonth && (
          <div
            data-testid="draft-banner"
            className="bg-amber-50 border border-amber-200 rounded-2xl p-3 flex items-center justify-between gap-2 shadow-subtle"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0">
                <Clock size={15} />
              </div>
              <div className="min-w-0">
                <span className="block text-xs font-bold text-amber-900 truncate">Bozza non pubblicata</span>
                <span className="block text-[10px] text-amber-700 truncate">Visibile solo a te finché non pubblichi</span>
              </div>
            </div>
            <button
              type="button"
              onClick={handlePublish}
              disabled={isPublishing}
              className="bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-bold text-xs px-3 py-1.5 rounded-xl shadow-sm flex items-center gap-1.5 shrink-0 transition-all disabled:opacity-60 cursor-pointer"
            >
              <Send size={12} className={isPublishing ? 'animate-pulse' : ''} />
              <span>{isPublishing ? 'Pubblico...' : 'Pubblica'}</span>
            </button>
          </div>
        )}

        {/* --- BOTTONI AZIONE PRIMARI (Genera Bozza & WhatsApp/Stampa) --- */}
        <div className="grid grid-cols-2 gap-2">
          {isManagerMode && onOpenGenerateModal && (
            <button
              onClick={onOpenGenerateModal}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-nicora-orange hover:bg-nicora-orange-hover text-white shadow-sm font-bold text-xs active:scale-95 transition-all"
            >
              <Zap size={15} />
              <span>Genera Bozza Turni</span>
            </button>
          )}
          {onOpenExportModal && (
            <button
              onClick={onOpenExportModal}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-nicora-teal-light hover:bg-nicora-teal-border/30 text-nicora-teal border border-nicora-teal-border/40 font-bold text-xs active:scale-95 transition-all ${
                !isManagerMode || !onOpenGenerateModal ? 'col-span-2' : ''
              }`}
            >
              <Share2 size={15} />
              <span>WhatsApp / Stampa</span>
            </button>
          )}
        </div>

        {/* --- SVUOTA TURNI SU MOBILE (sotto i due bottoni) --- */}
        {isManagerMode && onOpenClearModal && storeShiftsCount > 0 && (
          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={onOpenClearModal}
              className="text-neutral-500 hover:text-rose-700 text-xs font-medium flex items-center gap-1.5 py-1 px-2.5 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
            >
              <Trash2 size={13} className="text-neutral-400 group-hover:text-rose-600" />
              <span>Svuota turni...</span>
            </button>
          </div>
        )}

        {/* --- BANNER ALLERTA CRITICITÀ SETTIMANALE (solo admin) --- */}
        {isManagerMode && activeGaps.length > 0 && currentGap && (
          <div
            data-testid="coverage-alert-banner"
            className={`border rounded-2xl p-3.5 shadow-sm space-y-2.5 relative overflow-hidden animate-in fade-in ${
              currentGap.severity === 'critical'
                ? 'bg-[#ffdad6]/40 border-[#f5c2bc]/70'
                : 'bg-amber-50/70 border-amber-200'
            }`}
          >
            <div className="flex items-start gap-2.5">
              <div
                className={`w-7 h-7 rounded-full text-white flex items-center justify-center flex-shrink-0 shadow-sm mt-0.5 ${
                  currentGap.severity === 'critical' ? 'bg-[#ba1a1a]' : 'bg-amber-500'
                }`}
              >
                <AlertTriangle size={15} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider ${
                      currentGap.severity === 'critical' ? 'text-[#ba1a1a]' : 'text-amber-800'
                    }`}
                  >
                    {currentGap.severity === 'critical' ? 'Criticità Turno Rilevata' : 'Presidio Orario Incompleto'}
                  </span>
                  <span className="text-[11px] font-semibold text-neutral-500">
                    {activeGaps.length === 1
                      ? `${currentGap.dayMeta.dayShort} ${currentGap.dayMeta.dayNum}`
                      : `${activeGaps.length} scoperture`}
                  </span>
                </div>
                <p
                  className={`text-xs font-semibold mt-0.5 leading-snug ${
                    currentGap.severity === 'critical' ? 'text-[#151d1b]' : 'text-amber-950'
                  }`}
                >
                  <span className="font-bold underline decoration-amber-400/50">
                    {currentGap.dayMeta.dayName} {formatItalianDate(currentGap.dateStr)}
                  </span>
                  {`: ${currentGap.department} ${currentGap.hoursDescription.toLowerCase()}`}
                  {activeGaps.length > 1 && (
                    <span className="block text-[11px] font-normal text-neutral-500 mt-0.5">
                      (+ altre {activeGaps.length - 1} criticità nei giorni successivi)
                    </span>
                  )}
                  {monthCoverage && monthCoverage.totalGapsCount > activeGaps.length && (
                    <span className="block text-[11px] font-normal text-neutral-500 mt-0.5">
                      • {monthCoverage.totalGapsCount - activeGaps.length} in altre settimane del mese
                    </span>
                  )}
                </p>
              </div>
            </div>

            {/* Pulsanti: Ignora solo questo presidio e Trova Sostituto Guidato */}
            <div className="flex items-center justify-between pt-1">
              <span className="text-[10px] text-neutral-400 italic">
                {activeGaps.length > 1 ? `1 di ${activeGaps.length}` : ''}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleIgnoreGap(currentGap.id)}
                  title={`Ignora solo ${currentGap.department} del ${currentGap.dayMeta.dayShort} (${currentGap.startMissing}–${currentGap.endMissing})`}
                  className="px-3 py-1.5 rounded-xl border border-neutral-300 bg-white/90 hover:bg-white text-neutral-700 text-xs font-semibold active:scale-95 transition-all shadow-sm"
                >
                  Ignora questo presidio
                </button>

                <button
                  type="button"
                  onClick={() => setIsWizardOpen(true)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-white shadow-sm text-xs font-semibold active:scale-95 transition-all ${
                    hasActiveCritical
                      ? 'bg-nicora-orange hover:bg-nicora-orange-hover'
                      : 'bg-amber-600 hover:bg-amber-700'
                  }`}
                >
                  <UserSearch size={15} />
                  <span>Trova Sostituto</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* --- BANNER INFORMATIVO COPERTURA MESE (quando la settimana è OK ma il mese ha criticità) --- */}
        {isManagerMode &&
          !isEmptyPeriod &&
          activeGaps.length === 0 &&
          monthCoverage &&
          monthCoverage.totalGapsCount > 0 &&
          Boolean(monthCoverage.firstGapDateStr) &&
          onJumpToDate && (
            <div className="bg-amber-50/80 border border-amber-200/90 rounded-2xl p-3.5 shadow-sm space-y-2 relative overflow-hidden animate-in fade-in">
              <div className="flex items-start gap-2.5">
                <div className="w-7 h-7 rounded-full bg-amber-500 text-white flex items-center justify-center flex-shrink-0 shadow-sm mt-0.5">
                  <Info size={15} />
                </div>
                <div className="flex-1 min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
                    Settimana coperta • Altre criticità nel mese
                  </span>
                  <p className="text-xs font-semibold text-amber-950 mt-0.5 leading-snug">
                    Nessuna criticità in questa settimana. Rilevati però{' '}
                    <span className="font-bold underline decoration-amber-400">
                      {monthCoverage.totalGapsCount} presidi incompleti
                    </span>{' '}
                    in altre settimane del mese.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end pt-1">
                <button
                  type="button"
                  onClick={() => monthCoverage.firstGapDateStr && onJumpToDate(monthCoverage.firstGapDateStr)}
                  className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold active:scale-95 transition-all shadow-sm flex items-center gap-1.5"
                >
                  <span>Vai alla settimana scoperta ({formatItalianDate(monthCoverage.firstGapDateStr!)})</span>
                  <ArrowRight size={13} />
                </button>
              </div>
            </div>
          )}

        {/* --- SELETTORE GIORNI SETTIMANA A PILLOLE (7 Giorni) --- */}
        <div className="bg-white rounded-2xl p-2 border border-nicora-sage-border shadow-clean">
          <div className="grid grid-cols-7 gap-1">
            {weekDays.map((day) => {
              const isSelected = day.dateStr === selectedDayMeta.dateStr;
              const curDayShifts = shifts.filter((s) => s.date === day.dateStr);
              const curWorking = curDayShifts.filter(
                (s) => s.type !== 'riposo' && s.type !== 'ferie' && s.type !== 'malattia'
              );
              const curCassa = curWorking.some(
                (s) => s.department === 'Cassa' || s.areaNote?.toLowerCase().includes('cassa')
              );

              const parts = day.dateStr.split('-');
              const dYear = parseInt(parts[0], 10);
              const dMonth = parseInt(parts[1], 10);
              const dPrefix = `${dYear}-${String(dMonth).padStart(2, '0')}-`;
              const hasRealMonthShifts = shifts.some((s) => s.locationId === activeLocation && s.date.startsWith(dPrefix));
              const hasDraft = weekShiftsCount > 0 && hasRealMonthShifts && hasDraftGenerated(activeLocation, dYear, dMonth);
              const isPastDay = day.dateStr < (weekDays.find((d) => d.isToday)?.dateStr || '');
              const shouldSkipDotAlert = !hasDraft || isPastDay;

              const dayActiveGaps = activeGaps.filter((g) => g.dateStr === day.dateStr);
              const hasDayGaps = dayActiveGaps.length > 0;

              return (
                <button
                  key={day.dateStr}
                  onClick={() => onSelectDate(day.dateStr)}
                  className={`py-2 px-1 rounded-xl text-center flex flex-col items-center justify-between transition-all touch-manipulation relative ${
                    isSelected
                      ? 'bg-nicora-teal-dark text-white shadow-md scale-[1.03]'
                      : day.isToday
                      ? 'bg-nicora-orange-light text-nicora-orange border border-nicora-orange-border'
                      : 'bg-neutral-50 text-neutral-600 hover:bg-neutral-100 border border-transparent'
                  }`}
                >
                  <span
                    className={`text-[9px] font-bold uppercase ${
                      isSelected
                        ? 'text-white/80'
                        : day.isToday
                        ? 'text-nicora-orange'
                        : 'text-neutral-400'
                    }`}
                  >
                    {day.isToday && !isSelected ? 'OGGI' : day.dayShort}
                  </span>
                  <span
                    className={`text-sm font-bold my-0.5 ${
                      isSelected ? 'text-white' : day.isToday ? 'text-nicora-orange' : 'text-neutral-800'
                    }`}
                  >
                    {day.dayNum}
                  </span>

                  {/* Dot stato copertura presidi / cassa */}
                  <div className="flex items-center gap-0.5 mt-0.5">
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        hasDayGaps && !shouldSkipDotAlert
                          ? 'bg-rose-500 animate-pulse'
                          : curCassa
                          ? isSelected
                            ? 'bg-emerald-300'
                            : 'bg-emerald-500'
                          : shouldSkipDotAlert
                          ? 'bg-neutral-300'
                          : 'bg-rose-500 animate-pulse'
                      }`}
                      title={
                        hasDayGaps && !shouldSkipDotAlert
                          ? `Presidi scoperti (${dayActiveGaps.length}): ${dayActiveGaps.map((g) => g.department).join(', ')}`
                          : curCassa
                          ? 'Cassa coperta'
                          : shouldSkipDotAlert
                          ? (isPastDay ? 'Giorno passato' : 'Non pianificato')
                          : 'Cassa scoperta!'
                      }
                    />
                    {day.isMerchandiseArrival && (
                      <Truck
                        size={10}
                        className={isSelected ? 'text-white/80' : 'text-sky-600'}
                        aria-label="Arrivo merci"
                      />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* --- BARRA DI RICERCA & FILTRI REPARTO A PULSANTI (Niente Select, Niente Bottone Cassa Verde) --- */}
        <div className="space-y-2.5">
          {/* Campo di ricerca collaboratore */}
          <div className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cerca collaboratore per nome o mansione..."
              className="w-full bg-white border border-nicora-sage-border rounded-xl pl-9 pr-3 py-2 text-xs font-semibold focus:ring-2 focus:ring-nicora-teal focus:outline-none shadow-clean placeholder:text-neutral-400"
            />
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-neutral-400">
              <Search size={14} />
            </div>
          </div>

          {/* Elenco bottoni cliccabili per reparti con conteggio attivo */}
          <div className="flex items-center gap-1.5 overflow-x-auto pt-1 pb-2 px-0.5 scrollbar-none text-xs">
            <button
              onClick={() => setSelectedDeptFilter('all')}
              className={`px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition-all flex items-center gap-1.5 ${
                selectedDeptFilter === 'all'
                  ? 'bg-nicora-teal-dark text-white shadow-sm'
                  : 'bg-white text-neutral-600 border border-nicora-sage-border hover:bg-neutral-50'
              }`}
            >
              <span>Tutti</span>
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                  selectedDeptFilter === 'all' ? 'bg-white/20 text-white' : 'bg-neutral-100 text-neutral-600'
                }`}
              >
                {employees.length}
              </span>
            </button>

            {getLocationDepartments(location.id, true).map((dept) => {
              const isSelected = selectedDeptFilter === dept;
              const count = getDeptWorkingCount(dept);
              const theme = getDeptTheme(dept);

              return (
                <button
                  key={dept}
                  onClick={() => setSelectedDeptFilter(dept)}
                  className={`px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition-all border flex items-center gap-1.5 ${
                    isSelected
                      ? `${theme.badgeBg} shadow-sm ring-2 ring-current/20`
                      : 'bg-white text-neutral-600 border-nicora-sage-border hover:bg-neutral-50'
                  }`}
                >
                  <span>{dept}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                      isSelected ? 'bg-black/10' : 'bg-neutral-100 text-neutral-500'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* --- SCHEDE COLLABORATORI (Design Ispirato a Stitch) --- */}
        <div className="space-y-2">
          {sortedEmployees.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 text-center text-neutral-400 border border-nicora-sage-border text-xs space-y-2">
              <Users size={32} className="mx-auto text-neutral-300" />
              <p className="font-semibold text-neutral-600">
                Nessun collaboratore trovato per i filtri selezionati.
              </p>
              {selectedDeptFilter !== 'all' && (
                <button
                  onClick={() => setSelectedDeptFilter('all')}
                  className="text-nicora-orange font-bold hover:underline text-xs"
                >
                  Mostra tutti i collaboratori
                </button>
              )}
            </div>
          ) : (
            sortedEmployees.map((emp) => {
              const shift = dayShifts.find((s) => s.employeeId === emp.id);
              const isOff = !shift || shift.type === 'riposo';
              const isFerie = shift?.type === 'ferie';
              const isMalattia = shift?.type === 'malattia';
              const isWorking = !isOff && !isFerie && !isMalattia && Boolean(shift);

              const rawDept = shift?.department || emp.role;
              const effectiveDept = normalizeDepartment(rawDept, location.id) || 'Cassa';
              const theme = getDeptTheme(effectiveDept);
              const shiftStyle = shift ? SHIFT_COLORS[shift.type] : SHIFT_COLORS.riposo;

              // Monte ore settimanale
              const weeklyHours = calculateEmployeeWeeklyHours(emp, currentWeekShifts);

              return (
                <div
                  key={emp.id}
                  data-testid="mobile-shift-card"
                  onClick={() => {
                    if (isManagerMode && shift) {
                      onEditShift(shift);
                    }
                  }}
                  className={`bg-white rounded-2xl p-3.5 border border-nicora-sage-border shadow-clean transition-all ${
                    isManagerMode
                      ? 'cursor-pointer hover:border-nicora-teal active:scale-[0.99] hover:shadow-md'
                      : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    
                    {/* Lato Sinistro: Avatar Circolare & Info */}
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center font-serif font-bold text-base flex-shrink-0 shadow-subtle ${theme.bgAvatar} ${theme.textAvatar}`}
                      >
                        {emp.name.charAt(0).toUpperCase()}
                      </div>

                      <div className="flex flex-col min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-serif font-bold text-sm text-nicora-title truncate">
                            {emp.name}
                          </span>
                          {emp.isManager && (
                            <span className="px-1.5 py-0.5 rounded bg-nicora-teal-light text-nicora-teal text-[9px] font-bold uppercase">
                              Resp.
                            </span>
                          )}
                          {emp.contractHours && emp.contractHours < 40 && (
                            <span className="px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-600 text-[9px] font-bold">
                              Part-Time ({emp.contractHours}h)
                            </span>
                          )}
                          {shift?.isCustomHours && (
                            <span
                              className="bg-amber-100 text-amber-900 border border-amber-300 text-[9px] font-bold px-1.5 py-0.5 rounded-full flex items-center gap-0.5"
                              title="Orario Concordato / Modificato"
                            >
                              <Sparkles size={9} className="text-amber-600" />
                              <span>Speciale</span>
                            </span>
                          )}
                        </div>

                        {/* Reparto e Ruolo con Icona tematica / Riposo */}
                        <div className="flex items-center gap-1 text-neutral-500 text-[11px] mt-0.5 truncate">
                          {isOff ? (
                            <>
                              <Coffee size={13} className="text-neutral-500 shrink-0" />
                              <span className="font-semibold text-neutral-600 truncate">
                                Riposo
                              </span>
                            </>
                          ) : (
                            <>
                              <theme.icon size={13} className={theme.textAvatar} />
                              <span className="font-semibold text-neutral-700 truncate">
                                {shift?.areaNote || effectiveDept}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Lato Destro: Orario Turno / Stato e Monte Ore */}
                    <div className="flex flex-col items-end flex-shrink-0 space-y-1 text-right">
                      {isOff ? (
                        <span className="inline-flex items-center gap-1 bg-neutral-100 text-neutral-600 text-[11px] font-bold px-2.5 py-1 rounded-xl border border-neutral-200">
                          <Coffee size={12} />
                          <span>Riposo</span>
                        </span>
                      ) : isFerie ? (
                        <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-xl ${SHIFT_STATUS_THEME.ferie.pill}`}>
                          <Palmtree size={12} />
                          <span>Ferie</span>
                        </span>
                      ) : isMalattia ? (
                        <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-xl ${SHIFT_STATUS_THEME.malattia.pill}`}>
                          <Stethoscope size={12} />
                          <span>Malattia</span>
                        </span>
                      ) : (
                        <span
                          className={`font-bold text-xs px-2.5 py-0.5 rounded-lg border shadow-subtle ${shiftStyle.bg} ${shiftStyle.text} ${shiftStyle.border}`}
                        >
                          {shift.startTime || '08:30'} — {shift.endTime || '19:30'}
                        </span>
                      )}

                      {/* Monte ore settimanale */}
                      <div className="flex items-center gap-1 text-[10px]">
                        <span className="text-neutral-400">Monte ore:</span>
                        <span
                          className={`font-bold ${
                            weeklyHours.isContractFulfilled ? 'text-emerald-700' : 'text-neutral-600'
                          }`}
                        >
                          {weeklyHours.totalAccountedHours}h / {weeklyHours.contractHours}h
                        </span>
                      </div>
                    </div>

                  </div>

                  {/* Barra footer card: se manager, mostra indicazione click modifica */}
                  {isManagerMode && isWorking && (
                    <div className="mt-2 pt-1.5 border-t border-neutral-100 flex items-center justify-between text-[10px] text-neutral-400">
                      <span className="capitalize">{shift?.type}</span>
                      <span className="text-nicora-teal font-bold flex items-center gap-0.5">
                        <Edit3 size={11} />
                        <span>Modifica turno</span>
                      </span>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
        </>
        )}

      </div>

      {/* Modale Assistente Sostituzione Presidi Passo-Passo */}
      <StaffSubstitutionWizard
        isOpen={isWizardOpen}
        onClose={() => setIsWizardOpen(false)}
        gaps={activeGaps}
        employees={(allStoreEmployees || employees).filter((e) => !e.isOwner)}
        shifts={shifts}
        locationId={activeLocation}
        onApplyShift={(newShift) => {
          if (onApplyShift) {
            onApplyShift(newShift);
          }
        }}
        onIgnoreGap={handleIgnoreGap}
      />
    </div>
  );
};
