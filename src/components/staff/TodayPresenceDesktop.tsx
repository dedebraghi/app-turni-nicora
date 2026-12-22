import React, { useState } from 'react';
import { Employee, LocationId, Shift } from '../../domain/types';
import { LOCATIONS } from '../../domain/mockData';
import { getDepartmentPillClass } from '../../domain/departmentTheme';
import {
  ArrowRight,
  Building2,
  Clock,
  Coffee,
  Edit3,
  LayoutGrid,
  MapPin,
  Palmtree,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  User,
  Users,
} from 'lucide-react';

interface TodayPresenceDesktopProps {
  currentDate: string;
  currentEmployee?: Employee;
  currentEmployeeId: string;
  employees: Employee[];
  shifts: Shift[];
  isManagerMode: boolean;
  activeLocation: LocationId;
  onChangeLocation?: (loc: LocationId) => void;
  onEditShift: (shift: Shift) => void;
  onOpenPlanner?: () => void;
}

export const TodayPresenceDesktop: React.FC<TodayPresenceDesktopProps> = ({
  currentDate,
  currentEmployee,
  currentEmployeeId,
  employees,
  shifts,
  isManagerMode,
  activeLocation,
  onChangeLocation,
  onEditShift,
  onOpenPlanner,
}) => {
  const [selectedDeptFilter, setSelectedDeptFilter] = useState<string>('all');

  const storeEmployees = employees.filter((e) => e.locationId === activeLocation && e.isActive !== false && !e.isOwner);
  const locationInfo = LOCATIONS.find((l) => l.id === activeLocation);

  const todayStoreShifts = shifts.filter(
    (s) => s.locationId === activeLocation && s.date === currentDate
  );

  const getEmployee = (empId: string) => storeEmployees.find((e) => e.id === empId);

  // Calcolo Cassa
  const cassaShifts = todayStoreShifts.filter(
    (s) => (s.department === 'Cassa' || s.areaNote?.toLowerCase().includes('cassa')) &&
      s.type !== 'riposo' && s.type !== 'ferie' && s.type !== 'malattia'
  );
  const isCassaCovered = cassaShifts.length > 0;

  // Turni suddivisi tra presenti e riposo/assenti
  const workingShifts = todayStoreShifts.filter(
    (s) => s.type !== 'riposo' && s.type !== 'ferie' && s.type !== 'malattia'
  );
  const restShifts = todayStoreShifts.filter(
    (s) => s.type === 'riposo' || s.type === 'ferie' || s.type === 'malattia'
  );

  // Turno personale (cercato su tutti i turni del giorno come su Mobile)
  const myShift = shifts.find((s) => s.employeeId === currentEmployeeId && s.date === currentDate);
  const myEmployee = employees.find((e) => e.id === currentEmployeeId) || currentEmployee;

  const getShiftDept = (s: Shift) => {
    const emp = getEmployee(s.employeeId);
    return s.department || emp?.role || 'Altro';
  };

  // Filtro dipartimento
  const filteredWorkingShifts = workingShifts.filter((s) => {
    if (selectedDeptFilter === 'all') return true;
    return getShiftDept(s) === selectedDeptFilter;
  });

  const allDepartmentsList = [
    'Cassa',
    'Fioreria',
    'Decor',
    'Serra Calda',
    'Serra Fredda',
    'Area Tecnica',
    'Emporio',
    'Natale',
  ];

  const formatDisplayDate = (dStr: string) => {
    const d = new Date(`${dStr}T12:00:00`);
    return d.toLocaleDateString('it-IT', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  };

  const locationAddress =
    locationInfo?.address ||
    (activeLocation === 'gazzada'
      ? 'Via Gallarate 26, 21045 Gazzada Schianno (VA)'
      : 'Via Carnia 133, 21100 Varese (VA)');

  const isMyShiftWorking =
    myShift && myShift.type !== 'riposo' && myShift.type !== 'ferie' && myShift.type !== 'malattia';
  const myDept = myShift?.department || myEmployee?.role;
  const isOwnerSummaryMode = Boolean((myEmployee?.isOwner || isManagerMode) && !myShift);

  const isWorkingShift = (s: Shift) =>
    s.type !== 'riposo' && s.type !== 'ferie' && s.type !== 'malattia';
  const gazzadaPresentToday = shifts.filter(
    (s) => s.locationId === 'gazzada' && s.date === currentDate && isWorkingShift(s)
  ).length;
  const varesePresentToday = shifts.filter(
    (s) => s.locationId === 'varese' && s.date === currentDate && isWorkingShift(s)
  ).length;

  return (
    <div className="max-w-[1280px] w-full mx-auto space-y-7 pb-16">
      
      {/* 1. Top Meta & Quick KPIs Bar */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-2">
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-3">
            <span className="px-3.5 py-1 rounded-full bg-nicora-orange-light text-nicora-orange font-bold text-xs uppercase tracking-wider border border-nicora-orange-border">
              {locationInfo?.name || 'Nicora Garden'}
            </span>
            {todayStoreShifts.length === 0 ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-nicora-sage-light text-nicora-muted font-semibold text-xs border border-nicora-sage-border">
                <Clock size={13} />
                <span>Nessun turno pianificato</span>
              </span>
            ) : isCassaCovered ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 font-semibold text-xs border border-emerald-200 shadow-subtle">
                <ShieldCheck size={14} className="text-emerald-600" />
                <span>Cassa Presidiata ({cassaShifts.length})</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 text-rose-800 font-bold text-xs border border-rose-200 shadow-subtle">
                <ShieldAlert size={14} className="text-rose-600" />
                <span>Cassa scoperta</span>
              </span>
            )}
            <span className="hidden sm:inline-flex items-center gap-1 text-nicora-muted text-xs">
              <MapPin size={14} className="text-nicora-teal" />
              <span>{locationAddress}</span>
            </span>
          </div>

          <h1 className="font-serif text-3xl lg:text-4xl text-nicora-title font-medium tracking-tight capitalize">
            {formatDisplayDate(currentDate)}
          </h1>
        </div>

        {/* 3 Quick KPI Badges */}
        <div className="flex items-center gap-3 self-start lg:self-auto">
          <div className="flex flex-col items-center justify-center px-6 py-3 rounded-xl bg-white border border-nicora-sage-border shadow-subtle min-w-[110px]">
            <span className="text-[10px] uppercase font-bold tracking-wider text-nicora-muted">In Servizio</span>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="font-serif text-2xl font-bold text-nicora-teal">{workingShifts.length}</span>
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
            </div>
          </div>

          <div className="flex flex-col items-center justify-center px-6 py-3 rounded-xl bg-white border border-nicora-sage-border shadow-subtle min-w-[110px]">
            <span className="text-[10px] uppercase font-bold tracking-wider text-nicora-muted">Riposo / Ferie</span>
            <span className="font-serif text-2xl font-bold text-neutral-600 mt-0.5">{restShifts.length}</span>
          </div>

          <div className="flex flex-col items-center justify-center px-6 py-3 rounded-xl bg-nicora-orange-light border border-nicora-orange-border shadow-subtle min-w-[100px]">
            <span className="text-[10px] uppercase font-bold tracking-wider text-nicora-orange">Cassa</span>
            <span className="font-serif text-2xl font-bold text-nicora-orange mt-0.5">{cassaShifts.length}</span>
          </div>
        </div>
      </div>

      {/* 2. Hero Card: Riepilogo Direzione per Titolare / Il Tuo Turno per Staff */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-nicora-teal-dark via-nicora-teal to-[#072e31] text-white shadow-elevated p-6 sm:p-7 border border-white/10">
        {isOwnerSummaryMode ? (
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-black/25 text-nicora-orange-light font-bold text-xs uppercase tracking-wider inline-flex items-center gap-1.5 border border-white/10">
                  <Building2 size={13} />
                  <span>Riepilogo Direzione · {myEmployee?.name}</span>
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onChangeLocation?.('gazzada')}
                  className={`px-4 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    activeLocation === 'gazzada'
                      ? 'bg-white/15 border-nicora-orange/70'
                      : 'bg-black/20 border-white/10 hover:bg-white/10'
                  }`}
                >
                  <span className="text-[10px] uppercase tracking-wider text-emerald-100/80 font-semibold block">
                    Gazzada
                  </span>
                  <span className="font-serif text-xl font-bold text-white">
                    {gazzadaPresentToday} <span className="text-xs font-sans font-normal text-emerald-100/80">presenti</span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onChangeLocation?.('varese')}
                  className={`px-4 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    activeLocation === 'varese'
                      ? 'bg-white/15 border-nicora-orange/70'
                      : 'bg-black/20 border-white/10 hover:bg-white/10'
                  }`}
                >
                  <span className="text-[10px] uppercase tracking-wider text-emerald-100/80 font-semibold block">
                    Varese
                  </span>
                  <span className="font-serif text-xl font-bold text-white">
                    {varesePresentToday} <span className="text-xs font-sans font-normal text-emerald-100/80">presenti</span>
                  </span>
                </button>
              </div>
            </div>

            {onOpenPlanner && (
              <button
                type="button"
                onClick={onOpenPlanner}
                className="self-start lg:self-center inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-nicora-orange hover:bg-nicora-orange-hover active:scale-95 text-white text-xs font-bold shadow-sm transition-all cursor-pointer"
              >
                <LayoutGrid size={16} />
                <span>Apri Tabellone Turni</span>
                <ArrowRight size={15} />
              </button>
            )}
          </div>
        ) : (
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-black/30 text-emerald-200 font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-sm border border-white/10">
                  <User size={13} />
                  <span>Il Tuo Turno · {myEmployee?.name || 'Collaboratore'}</span>
                </span>
              </div>

              <div className="flex flex-wrap items-baseline gap-4">
                <div className="font-serif text-3xl lg:text-4xl text-white tracking-tight font-medium">
                  {!myShift
                    ? 'Nessun turno oggi'
                    : myShift.type === 'riposo'
                    ? 'Giorno di Riposo'
                    : myShift.type === 'ferie'
                    ? 'In Ferie'
                    : myShift.type === 'malattia'
                    ? 'In Malattia'
                    : `${myShift.startTime || '08:30'} — ${myShift.endTime || '19:30'}`}
                </div>
                {isMyShiftWorking && (
                  <span className="px-3.5 py-1 rounded-lg bg-[#285c54] text-white font-semibold text-xs shadow-sm">
                    {myShift.type === 'giornata' ? 'Giornata Intera' : `Turno ${myShift.type}`}
                  </span>
                )}
              </div>
            </div>

            {isMyShiftWorking && myDept && (
              <div className="flex items-center gap-3 self-start md:self-center">
                <span className="px-4 py-1.5 rounded-full font-bold text-xs uppercase tracking-wider shadow-sm bg-nicora-orange text-white">
                  {myDept}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3. Filter Pills Section */}
      <div className="flex flex-col gap-2.5">
        <span className="text-xs font-bold uppercase tracking-wider text-nicora-muted">
          Filtra per Reparto
        </span>
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
          <button
            type="button"
            onClick={() => setSelectedDeptFilter('all')}
            className={`flex items-center gap-2 px-4 py-2 rounded-full font-semibold text-xs whitespace-nowrap shadow-subtle transition-all ${
              selectedDeptFilter === 'all'
                ? 'bg-nicora-teal text-white shadow-sm'
                : 'bg-white hover:bg-neutral-50 text-neutral-700 border border-nicora-sage-border'
            }`}
          >
            <span>Tutti i Reparti</span>
            <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${
              selectedDeptFilter === 'all' ? 'bg-white/20 text-white' : 'bg-neutral-100 text-neutral-600'
            }`}>
              {workingShifts.length}
            </span>
          </button>

          {allDepartmentsList.map((dept) => {
            const count = workingShifts.filter((s) => getShiftDept(s) === dept).length;
            if (count === 0 && selectedDeptFilter !== dept) return null;
            const isSelected = selectedDeptFilter === dept;
            return (
              <button
                key={dept}
                type="button"
                onClick={() => setSelectedDeptFilter(dept)}
                className={`flex items-center gap-2 px-4 py-2 rounded-full font-semibold text-xs whitespace-nowrap shadow-subtle transition-all ${
                  isSelected
                    ? 'bg-nicora-orange text-white shadow-sm'
                    : 'bg-white hover:bg-neutral-50 text-neutral-700 border border-nicora-sage-border'
                }`}
              >
                <span>{dept}</span>
                <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                  isSelected ? 'bg-white/20 text-white' : 'bg-neutral-100 text-neutral-600'
                }`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Collaboratori in turno (Griglia unificata senza duplicati Mattina/Pomeriggio) */}
      <div className="space-y-3.5">
        <div className="flex items-center justify-between p-3 rounded-xl bg-gradient-to-r from-teal-50/80 to-transparent border border-teal-200/50 shadow-subtle">
          <div className="flex items-center gap-2 text-nicora-teal font-bold text-xs uppercase tracking-wider">
            <Users size={17} />
            <span>Collaboratori in turno</span>
          </div>
          <span className="px-2.5 py-0.5 rounded-full bg-white text-neutral-600 text-xs font-semibold shadow-subtle border border-nicora-sage-border">
            {filteredWorkingShifts.length} presenti
          </span>
        </div>

        {filteredWorkingShifts.length === 0 ? (
          <div className="bg-white rounded-xl p-8 text-center text-xs text-neutral-400 border border-dashed border-nicora-sage-border">
            Nessun collaboratore in servizio per questo filtro.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredWorkingShifts.map((shift) => (
              <DesktopShiftCard
                key={shift.id}
                shift={shift}
                employee={getEmployee(shift.employeeId)}
                isMe={shift.employeeId === currentEmployeeId}
                isManagerMode={isManagerMode}
                onEdit={() => onEditShift(shift)}
              />
            ))}
          </div>
        )}
      </div>

      {/* 5. Bottom Section: Riposo & Ferie del Giorno */}
      {restShifts.length > 0 && (
        <div className="space-y-3 pt-3">
          <div className="flex items-center justify-between">
            <h3 className="font-serif text-base font-semibold text-nicora-title flex items-center gap-2">
              <Coffee size={18} className="text-neutral-500" />
              <span>Collaboratori a Riposo, Ferie o Assenti ({restShifts.length})</span>
            </h3>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {restShifts.map((shift) => {
              const emp = getEmployee(shift.employeeId);
              if (!emp) return null;

              return (
                <div
                  key={shift.id}
                  onClick={() => isManagerMode && onEditShift(shift)}
                  className={`bg-white p-3.5 rounded-xl border border-nicora-sage-border flex items-center justify-between shadow-subtle transition-all ${
                    isManagerMode ? 'cursor-pointer hover:border-nicora-orange hover:shadow-sm' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-neutral-100 text-neutral-700 flex items-center justify-center font-bold text-xs shrink-0">
                      {emp.avatar || emp.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="font-serif text-sm font-semibold text-neutral-800 leading-tight truncate">
                        {emp.name}
                      </p>
                      <p className="text-[11px] text-neutral-500 flex items-center gap-1 mt-0.5">
                        {shift.type === 'ferie' ? (
                          <>
                            <Palmtree size={11} className="text-sky-600" />
                            <span>Ferie</span>
                          </>
                        ) : shift.type === 'malattia' ? (
                          <>
                            <Stethoscope size={11} className="text-rose-600" />
                            <span>Malattia</span>
                          </>
                        ) : (
                          <>
                            <Coffee size={11} className="text-neutral-500" />
                            <span>Giorno di riposo</span>
                          </>
                        )}
                      </p>
                    </div>
                  </div>
                  {isManagerMode && <Edit3 size={14} className="text-nicora-orange opacity-80 shrink-0" />}
                </div>
              );
            })}
          </div>
        </div>
      )}

    </div>
  );
};

interface DesktopShiftCardProps {
  shift: Shift;
  employee?: Employee;
  isMe: boolean;
  isManagerMode: boolean;
  onEdit: () => void;
}

const DesktopShiftCard: React.FC<DesktopShiftCardProps> = ({
  shift,
  employee,
  isMe,
  isManagerMode,
  onEdit,
}) => {
  if (!employee) return null;

  const dept = shift.department || employee.role;
  const isCassa = dept === 'Cassa';

  return (
    <div
      onClick={() => isManagerMode && onEdit()}
      className={`relative p-4 rounded-xl bg-white border shadow-subtle hover:shadow-md transition-all duration-200 overflow-hidden ${
        isMe
          ? 'border-nicora-orange ring-1 ring-nicora-orange/60 bg-amber-50/20'
          : isCassa
          ? 'border-rose-200/90'
          : 'border-nicora-sage-border hover:border-nicora-teal-border'
      } ${isManagerMode ? 'cursor-pointer active:scale-[0.99]' : ''}`}
    >
      <div className={`absolute left-0 top-0 bottom-0 w-1.5 ${
        isMe ? 'bg-nicora-orange' : isCassa ? 'bg-rose-500' : 'bg-nicora-teal'
      }`}></div>

      <div className="flex items-center justify-between gap-3 pl-2">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-11 h-11 rounded-full flex items-center justify-center font-serif text-sm font-semibold shrink-0 shadow-subtle ${
              isMe
                ? 'bg-nicora-orange text-white'
                : isCassa
                ? 'bg-rose-100 text-rose-800'
                : 'bg-nicora-teal-light text-nicora-teal'
            }`}
          >
            {employee.avatar || employee.name.slice(0, 2).toUpperCase()}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-serif text-base font-medium text-nicora-title truncate">
                {employee.name}
              </span>
              {isMe && (
                <span className="px-1.5 py-0.5 rounded bg-nicora-orange text-white text-[10px] uppercase font-bold">
                  TU
                </span>
              )}
              {employee.isManager && (
                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
                  Resp.
                </span>
              )}
            </div>

            <div className="mt-1 flex items-center gap-1.5">
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${getDepartmentPillClass(dept)}`}
              >
                {dept}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-col items-end text-right shrink-0">
          <div className="flex items-center gap-1 text-nicora-teal font-bold text-sm bg-neutral-50 px-2.5 py-1 rounded-lg border border-neutral-100">
            <Clock size={13} className={isCassa ? 'text-rose-600' : 'text-nicora-orange'} />
            <span>{shift.startTime || '08:30'} — {shift.endTime || '19:30'}</span>
          </div>
          <span className="text-[11px] text-nicora-muted mt-0.5 flex items-center gap-1">
            <span>{shift.type === 'giornata' ? 'Giornata Intera' : `Turno ${shift.type}`}</span>
            {isManagerMode && <Edit3 size={11} className="text-nicora-orange" />}
          </span>
        </div>
      </div>
    </div>
  );
};

