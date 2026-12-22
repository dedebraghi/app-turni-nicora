import React, { useState, useMemo } from 'react';
import { Department, Employee, LocationId, Shift, SkillScores } from '../../domain/types';
import { ALL_DEPARTMENTS, DEPARTMENT_COLORS, computePrimaryRole, getLocationDepartments } from '../../domain/rules';
import { getDepartmentPillClass } from '../../domain/departmentTheme';
import { LOCATIONS } from '../../domain/mockData';
import { MobileHeader } from '../layout/MobileHeader';
import {
  calculateMonthlyStoreReport,
  exportMonthlyReportCSV,
  printMonthlyReport,
} from '../../services/exportService';
import {
  AlertTriangle,
  Archive,
  Award,
  BarChart3,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  FileSpreadsheet,
  Info,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  MoreHorizontal,
  Phone,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react';

interface StaffPersonnelProps {
  currentEmployee?: Employee;
  employees: Employee[];
  shifts?: Shift[];
  activeLocation: LocationId;
  onChangeLocation?: (loc: LocationId) => void;
  onLogout?: () => void;
  onSaveEmployee: (employee: Employee) => void;
  onResetEmployeePin?: (employeeId: string) => void;
  onArchiveEmployee: (employeeId: string, isActive: boolean) => void;
  onDeleteEmployee?: (employeeId: string) => void;
  onUpdateSkillsAndHours?: (
    employeeId: string,
    skills: SkillScores,
    contractHours: number
  ) => void;
  onRefreshShifts?: () => Promise<void> | void;
  onOpenTutorial?: () => void;
}

export const StaffPersonnel: React.FC<StaffPersonnelProps> = ({
  currentEmployee,
  employees,
  shifts = [],
  activeLocation,
  onChangeLocation,
  onLogout,
  onSaveEmployee,
  onResetEmployeePin,
  onArchiveEmployee,
  onDeleteEmployee,
  onUpdateSkillsAndHours,
  onRefreshShifts,
  onOpenTutorial,
}) => {
  // Sotto-vista unificata: 'staff' (Organico, Anagrafica, Ore Contratto & Competenze) o 'monthly-report' (Report Ore & Export Mese)
  const [activeSubView, setActiveSubView] = useState<'staff' | 'monthly-report'>('staff');
  const [tabFilter, setTabFilter] = useState<'active' | 'archived'>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [employeeToDelete, setEmployeeToDelete] = useState<Employee | null>(null);
  const [employeeToResetPin, setEmployeeToResetPin] = useState<Employee | null>(null);
  const [openActionMenuId, setOpenActionMenuId] = useState<string | null>(null);
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);

  const hasCustomPinSet = (emp: Employee) =>
    Boolean(emp.hasCustomPin || (emp.password && emp.password !== '1234' && emp.password !== '123'));

  const handleConfirmResetPin = () => {
    if (!employeeToResetPin) return;
    if (onResetEmployeePin) {
      onResetEmployeePin(employeeToResetPin.id);
    } else {
      const updated: Employee = {
        ...employeeToResetPin,
        password: '1234',
        hasCustomPin: false,
      };
      onSaveEmployee(updated);
    }
    setEmployeeToResetPin(null);
  };

  // Mese e Anno selezionati per il report analitico
  const now = new Date();
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth() + 1); // 1-12

  const locationInfo = LOCATIONS.find((l) => l.id === activeLocation);
  const locationName = activeLocation === 'gazzada' ? 'Gazzada Schianno' : 'Varese Centro';
  const locationAddress =
    locationInfo?.address ||
    (activeLocation === 'gazzada'
      ? 'Via Gallarate 26, 21045 Gazzada Schianno (VA)'
      : 'Via Carnia 133, 21100 Varese (VA)');

  const gazzadaStaffCount = employees.filter(
    (e) => e.locationId === 'gazzada' && e.isActive !== false && !e.isOwner
  ).length;
  const vareseStaffCount = employees.filter(
    (e) => e.locationId === 'varese' && e.isActive !== false && !e.isOwner
  ).length;

  // Calcolo aggregazione analitica mensile
  const monthlySummary = useMemo(() => {
    return calculateMonthlyStoreReport(
      employees,
      shifts,
      activeLocation,
      selectedYear,
      selectedMonth
    );
  }, [employees, shifts, activeLocation, selectedYear, selectedMonth]);

  const handlePrevMonth = () => {
    if (selectedMonth === 1) {
      setSelectedMonth(12);
      setSelectedYear((y) => y - 1);
    } else {
      setSelectedMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (selectedMonth === 12) {
      setSelectedMonth(1);
      setSelectedYear((y) => y + 1);
    } else {
      setSelectedMonth((m) => m + 1);
    }
  };

  const handleCurrentMonth = () => {
    const today = new Date();
    setSelectedYear(today.getFullYear());
    setSelectedMonth(today.getMonth() + 1);
  };

  // Dipendenti della sede corrente (oppure mobili attivi) esclusi i titolari
  const storeEmployees = employees.filter(
    (e) => (e.locationId === activeLocation || (e.isMobile && e.isActive !== false)) && !e.isOwner
  );
  const activeEmployees = storeEmployees.filter((e) => e.isActive !== false);
  const archivedEmployees = storeEmployees.filter((e) => e.isActive === false);

  // State locale per modifiche rapide competenze e ore di contratto
  const [editableStaff, setEditableStaff] = useState<
    Record<string, { skills: SkillScores; contractHours: number }>
  >(() => {
    const initial: Record<string, { skills: SkillScores; contractHours: number }> = {};
    employees.forEach((emp) => {
      initial[emp.id] = {
        skills: { ...emp.skills },
        contractHours: emp.contractHours || 40,
      };
    });
    return initial;
  });

  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  // Gestione cambio punteggio competenza
  const handleScoreChange = (empId: string, dept: Department, newScore: number) => {
    const clamped = Math.max(1, Math.min(10, newScore));
    setEditableStaff((prev) => {
      const current = prev[empId] || {
        skills: employees.find((e) => e.id === empId)?.skills || {
          Cassa: 5,
          Fioreria: 5,
          Decor: 5,
          'Serra Calda': 5,
          'Serra Fredda': 5,
        },
        contractHours: employees.find((e) => e.id === empId)?.contractHours || 40,
      };
      return {
        ...prev,
        [empId]: {
          ...current,
          skills: {
            ...current.skills,
            [dept]: clamped,
          },
        },
      };
    });
    setHasUnsavedChanges(true);
  };

  // Gestione cambio ore contratto
  const handleContractHoursChange = (empId: string, hours: number) => {
    const clamped = Math.max(10, Math.min(50, hours));
    setEditableStaff((prev) => {
      const current = prev[empId] || {
        skills: employees.find((e) => e.id === empId)?.skills || {
          Cassa: 5,
          Fioreria: 5,
          Decor: 5,
          'Serra Calda': 5,
          'Serra Fredda': 5,
        },
        contractHours: employees.find((e) => e.id === empId)?.contractHours || 40,
      };
      return {
        ...prev,
        [empId]: {
          ...current,
          contractHours: clamped,
        },
      };
    });
    setHasUnsavedChanges(true);
  };

  // Salva tutte le modifiche rapide di competenze e ore contratto
  const handleSaveAllQuickChanges = () => {
    Object.entries(editableStaff).forEach(([empId, data]) => {
      const original = employees.find((e) => e.id === empId);
      if (original) {
        if (
          JSON.stringify(original.skills) !== JSON.stringify(data.skills) ||
          (original.contractHours || 40) !== data.contractHours
        ) {
          const updated: Employee = {
            ...original,
            skills: data.skills,
            contractHours: data.contractHours,
          };
          onSaveEmployee(updated);
          if (onUpdateSkillsAndHours) {
            onUpdateSkillsAndHours(empId, data.skills, data.contractHours);
          }
        }
      }
    });
    setHasUnsavedChanges(false);
  };

  // Form State per Nuovo / Modifica Anagrafica (senza esposizione PIN)
  const [formData, setFormData] = useState<{
    id: string;
    name: string;
    locationId: LocationId;
    role: Department;
    contractHours: number;
    email: string;
    phone: string;
    isManager: boolean;
    isMobile: boolean;
    skills: SkillScores;
  }>({
    id: '',
    name: '',
    locationId: activeLocation,
    role: 'Cassa',
    contractHours: 40,
    email: '',
    phone: '',
    isManager: false,
    isMobile: false,
    skills: { Cassa: 5, Fioreria: 5, Decor: 5, 'Serra Calda': 5, 'Serra Fredda': 5 },
  });

  const openCreateModal = () => {
    setFormData({
      id: `emp-${activeLocation.slice(0, 2)}-${Date.now()}`,
      name: '',
      locationId: activeLocation,
      role: 'Cassa',
      contractHours: 40,
      email: '',
      phone: '',
      isManager: false,
      isMobile: false,
      skills: { Cassa: 6, Fioreria: 5, Decor: 5, 'Serra Calda': 5, 'Serra Fredda': 5 },
    });
    setEditingEmployee(null);
    setIsNewModalOpen(true);
  };

  const openEditModal = (emp: Employee) => {
    const currentQuick = editableStaff[emp.id];
    setFormData({
      id: emp.id,
      name: emp.name,
      locationId: emp.locationId || activeLocation,
      role: emp.role,
      contractHours: currentQuick?.contractHours || emp.contractHours || 40,
      email: emp.email || '',
      phone: emp.phone || '',
      isManager: Boolean(emp.isManager),
      isMobile: Boolean(emp.isMobile),
      skills: currentQuick?.skills ? { ...currentQuick.skills } : { ...emp.skills },
    });
    setEditingEmployee(emp);
    setIsNewModalOpen(true);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) return;

    const avatar = formData.name
      .split(' ')
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

    const employeeToSave: Employee = {
      id: formData.id,
      name: formData.name.trim(),
      locationId: formData.locationId,
      role: formData.role,
      skills: formData.skills,
      avatar,
      email:
        formData.email.trim() ||
        `${formData.name.toLowerCase().replace(/\s+/g, '.')}@nicoragarden.it`,
      phone: formData.phone.trim() || undefined,
      // Mantiene il PIN personale esistente del collaboratore o assegna il default iniziale '1234' per i nuovi assunti
      password: editingEmployee ? editingEmployee.password : '1234',
      hasCustomPin: editingEmployee ? editingEmployee.hasCustomPin : false,
      isManager: formData.isManager,
      isMobile: formData.isMobile,
      contractHours: Number(formData.contractHours) || 40,
      isActive: editingEmployee ? editingEmployee.isActive !== false : true,
    };

    onSaveEmployee(employeeToSave);

    setEditableStaff((prev) => ({
      ...prev,
      [employeeToSave.id]: {
        skills: { ...employeeToSave.skills },
        contractHours: employeeToSave.contractHours || 40,
      },
    }));

    setIsNewModalOpen(false);
  };

  const getScoreBadgeClass = (score: number) => {
    if (score >= 8) return 'bg-emerald-100 text-emerald-800 border-emerald-300 font-bold';
    if (score >= 5) return 'bg-amber-100 text-amber-800 border-amber-300 font-bold';
    return 'bg-neutral-100 text-neutral-600 border-neutral-200 font-medium';
  };

  // Filtraggio dipendenti nella vista unificata
  const displayedEmployees = (
    tabFilter === 'active' ? activeEmployees : archivedEmployees
  ).filter(
    (e) =>
      e.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      e.role.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <>
      {/* Header Mobile Condiviso (< 768px) */}
      <div className="block md:hidden">
        <MobileHeader
          title="Personale"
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
      </div>

      <div className="pt-[calc(4.25rem+env(safe-area-inset-top,0px))] md:pt-0 px-3.5 md:px-0 pb-[calc(6.75rem+env(safe-area-inset-bottom,0px))] md:pb-16 max-w-[1280px] w-full mx-auto space-y-5">
        {/* Intestazione Mobile Contestuale */}
        <div className="flex md:hidden items-center justify-between gap-2 pt-1">
          <div className="flex flex-col">
            <span className="text-[10px] font-bold text-nicora-orange uppercase tracking-widest">
              {locationInfo?.shortName ||
                (activeLocation === 'gazzada' ? 'Gazzada Schianno' : 'Varese')}
            </span>
            <h1 className="font-serif text-xl font-bold text-[#0a474b]">
              Organico &amp; Competenze
            </h1>
          </div>

          <div className="flex items-center gap-2">
            {hasUnsavedChanges && activeSubView === 'staff' && (
              <button
                onClick={handleSaveAllQuickChanges}
                className="bg-nicora-orange hover:bg-nicora-orange-hover text-white font-bold text-xs px-3 py-2 rounded-xl shadow-sm flex items-center gap-1 active:scale-95 transition-all"
              >
                <Check size={14} />
                <span>Salva</span>
              </button>
            )}
            <button
              onClick={openCreateModal}
              className="bg-[#002f32] hover:bg-black text-white font-bold text-xs px-3 py-2 rounded-xl shadow-sm flex items-center gap-1.5 active:scale-95 transition-all"
            >
              <UserPlus size={14} />
              <span>Nuovo</span>
            </button>
          </div>
        </div>

        {/* Header Desktop Ufficiale (Stile Stitch) */}
        <div className="hidden md:flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-2">
          <div className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center gap-3">
              <span className="px-3.5 py-1 rounded-full bg-nicora-orange-light text-nicora-orange font-bold text-xs uppercase tracking-wider border border-nicora-orange-border">
                {locationInfo?.name || 'Nicora Garden'}
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 font-semibold text-xs border border-emerald-200 shadow-subtle">
                <Users size={14} className="text-emerald-600" />
                <span>{activeEmployees.length} Collaboratori Attivi</span>
              </span>
              <span className="hidden sm:inline-flex items-center gap-1 text-nicora-muted text-xs">
                <MapPin size={14} className="text-nicora-teal" />
                <span>{locationAddress}</span>
              </span>
            </div>

            <h1 className="font-serif text-3xl lg:text-4xl text-nicora-title font-medium tracking-tight">
              Personale &amp; Competenze
            </h1>
            <p className="text-sm text-nicora-muted">
              Gestione unificata di anagrafica, ore settimanali da contratto, matrice competenze per reparto e report mensile.
            </p>
          </div>

          <div className="flex items-center gap-2.5 self-start lg:self-auto">
            {hasUnsavedChanges && activeSubView === 'staff' && (
              <button
                onClick={handleSaveAllQuickChanges}
                className="bg-nicora-orange hover:bg-nicora-orange-hover text-white font-bold text-xs px-4 py-2.5 rounded-xl shadow-sm flex items-center gap-1.5 active:scale-95 transition-all min-h-[42px]"
              >
                <Check size={16} />
                <span>Salva Modifiche</span>
              </button>
            )}

            <button
              onClick={openCreateModal}
              className="bg-nicora-teal hover:bg-nicora-teal-hover text-white font-bold text-xs px-4 py-2.5 rounded-xl shadow-sm flex items-center gap-1.5 active:scale-95 transition-all min-h-[42px]"
            >
              <UserPlus size={16} />
              <span>Nuovo Collaboratore</span>
            </button>
          </div>
        </div>

        {/* Selettore Sotto-Vista Pulito (2 sole tab: Organico & Competenze vs Report Ore & Export Mese) */}
        <div className="bg-nicora-card rounded-2xl p-2 border border-nicora-sage-border shadow-clean flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setActiveSubView('staff')}
            className={`flex-1 sm:flex-initial py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all ${
              activeSubView === 'staff'
                ? 'bg-nicora-teal text-white shadow-sm'
                : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
            }`}
          >
            <Users size={15} />
            <span>Organico, Competenze &amp; Contratto ({activeEmployees.length})</span>
          </button>

          <button
            onClick={() => setActiveSubView('monthly-report')}
            className={`flex-1 sm:flex-initial py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all ${
              activeSubView === 'monthly-report'
                ? 'bg-nicora-teal text-white shadow-sm'
                : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
            }`}
          >
            <BarChart3 size={15} />
            <span>Report Ore &amp; Export Mese</span>
          </button>
        </div>

        {/* Barra di Ricerca e Filtro Attivi / Archiviati */}
        <div className="flex flex-col gap-2.5">
          {activeSubView === 'staff' ? (
            <div className="flex flex-col md:flex-row md:items-center gap-2.5 w-full">
              <div className="flex bg-neutral-100 p-1 rounded-xl w-full md:w-auto shrink-0">
                <button
                  onClick={() => setTabFilter('active')}
                  className={`flex-1 md:flex-initial py-1.5 px-3.5 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-all ${
                    tabFilter === 'active'
                      ? 'bg-white text-nicora-teal shadow-sm'
                      : 'text-neutral-500 hover:text-neutral-800'
                  }`}
                >
                  <UserCheck size={13} />
                  <span>Attivi ({activeEmployees.length})</span>
                </button>
                <button
                  onClick={() => setTabFilter('archived')}
                  className={`flex-1 md:flex-initial py-1.5 px-3.5 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-all ${
                    tabFilter === 'archived'
                      ? 'bg-white text-neutral-900 shadow-sm'
                      : 'text-neutral-500 hover:text-neutral-800'
                  }`}
                >
                  <Archive size={13} />
                  <span>Archiviati ({archivedEmployees.length})</span>
                </button>
              </div>

              <div className="bg-amber-50 border border-amber-200 rounded-xl p-2.5 flex items-start sm:items-center gap-2 text-xs text-amber-900 w-full min-w-0">
                <Info size={16} className="text-nicora-orange flex-shrink-0 mt-0.5 sm:mt-0" />
                <span className="text-[11px] leading-tight break-words">
                  <strong>Regole Nicora:</strong> Tutti lavorano <strong>5 giorni/settimana</strong>. Le ore di contratto settimanali vengono ripartite sui 5 turni garantendo la copertura dei reparti.
                </span>
              </div>
            </div>
          ) : (
            <div className="text-xs text-neutral-500 font-medium">
              Filtra il riepilogo mensile per nominativo o reparto primario:
            </div>
          )}

          <div className="relative w-full">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cerca collaboratore per nome o reparto..."
              className="w-full bg-white border border-nicora-sage-border rounded-xl pl-8 pr-3 py-2 text-xs font-semibold focus:ring-2 focus:ring-nicora-teal focus:outline-none shadow-clean"
            />
            <Search size={14} className="absolute left-2.5 top-2.5 text-neutral-400 pointer-events-none" />
          </div>
        </div>

        {/* --- VISTA 1 UNIFICATA: ORGANICO, ANAGRAFICA, ORE CONTRATTO & COMPETENZE (1-10) --- */}
        {activeSubView === 'staff' && (
          <div className="space-y-3">
            {displayedEmployees.length === 0 ? (
              <div className="bg-white rounded-2xl p-8 text-center text-neutral-400 border border-nicora-sage-border text-xs">
                <Users size={32} className="mx-auto mb-2 text-neutral-300" />
                Nessun collaboratore trovato in questa categoria.
              </div>
            ) : (
              displayedEmployees.map((emp) => {
                const isArchived = emp.isActive === false;
                const deptStyle = DEPARTMENT_COLORS[emp.role] || DEPARTMENT_COLORS['Cassa'];
                const currentData = editableStaff[emp.id] || {
                  skills: emp.skills,
                  contractHours: emp.contractHours || 40,
                };
                const currentScores = currentData.skills;
                const currentHours = currentData.contractHours;

                return (
                  <div
                    key={emp.id}
                    className={`bg-white rounded-2xl p-4 sm:p-5 border transition-all shadow-clean space-y-3.5 ${
                      isArchived
                        ? 'opacity-75 bg-neutral-50/70 border-dashed border-neutral-300'
                        : 'border-nicora-sage-border hover:border-nicora-teal-border/70'
                    }`}
                  >
                    {/* Riga 1: Dati Anagrafici, Contatti e Azioni Anagrafica/Archiviazione */}
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-neutral-100">
                      <div className="flex items-start sm:items-center gap-3">
                        <span className="w-11 h-11 rounded-2xl bg-nicora-teal-light text-nicora-teal font-bold text-xs flex items-center justify-center border border-nicora-teal-border/40 flex-shrink-0">
                          {emp.avatar}
                        </span>
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="font-bold text-sm sm:text-base text-nicora-title">
                              {emp.name}
                            </h4>
                            <span
                              className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${getDepartmentPillClass(emp.role)}`}
                            >
                              {emp.role}
                            </span>
                            {emp.isManager && (
                              <span className="text-[10px] bg-amber-100 text-amber-800 font-bold px-2 py-0.5 rounded-full flex items-center gap-0.5">
                                <ShieldCheck size={10} /> Direzione
                              </span>
                            )}
                            {emp.isMobile && (
                              <span className="text-[10px] bg-sky-100 text-sky-800 font-bold px-2 py-0.5 rounded-full">
                                Jolly Mobile
                              </span>
                            )}
                            {isArchived && (
                              <span className="bg-neutral-200 text-neutral-700 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                Archiviato
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-neutral-500">
                            {emp.email && (
                              <span className="flex items-center gap-1 text-neutral-600">
                                <Mail size={12} className="text-neutral-400" />
                                {emp.email}
                              </span>
                            )}
                            {emp.phone && (
                              <span className="flex items-center gap-1 text-neutral-600">
                                <Phone size={12} className="text-neutral-400" />
                                {emp.phone}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full lg:w-auto">
                        {/* Controller Ore da Contratto Settimanali (pulito, max 2 livelli) */}
                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 bg-nicora-sage-light/70 px-2.5 py-1.5 rounded-xl w-full sm:w-auto">
                          <div className="flex items-center gap-1 mr-0.5">
                            <Clock size={13} className="text-nicora-teal flex-shrink-0" />
                            <span className="text-[11px] font-semibold text-nicora-muted">Ore</span>
                          </div>

                          <div className="flex items-center gap-1">
                            {[40, 30, 24, 20].map((h) => (
                              <button
                                key={h}
                                type="button"
                                onClick={() => handleContractHoursChange(emp.id, h)}
                                className={`px-2 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                  currentHours === h
                                    ? 'bg-nicora-teal-dark text-white shadow-subtle'
                                    : 'bg-white text-neutral-600 hover:bg-neutral-100 border border-nicora-sage-border'
                                }`}
                              >
                                {h}h
                              </button>
                            ))}
                          </div>

                          <div className="flex items-center gap-1 pl-1.5 border-l border-nicora-sage-border ml-auto sm:ml-0">
                            <button
                              type="button"
                              onClick={() => handleContractHoursChange(emp.id, currentHours - 2)}
                              className="w-6 h-6 rounded-md bg-white border border-nicora-sage-border text-neutral-700 font-bold text-xs flex items-center justify-center hover:bg-neutral-100 active:scale-90 cursor-pointer"
                              title="Diminuisci ore settimanali"
                            >
                              -
                            </button>
                            <span className="text-xs font-bold text-nicora-title w-7 text-center">
                              {currentHours}h
                            </span>
                            <button
                              type="button"
                              onClick={() => handleContractHoursChange(emp.id, currentHours + 2)}
                              className="w-6 h-6 rounded-md bg-white border border-nicora-sage-border text-neutral-700 font-bold text-xs flex items-center justify-center hover:bg-neutral-100 active:scale-90 cursor-pointer"
                              title="Aumenta ore settimanali"
                            >
                              +
                            </button>
                          </div>
                        </div>

                        {/* Azioni compatte: Modifica + Menu ··· stile iOS */}
                        <div className="flex items-center gap-1.5 w-full sm:w-auto">
                          <button
                            type="button"
                            onClick={() => openEditModal(emp)}
                            className="flex-1 sm:flex-initial px-3.5 py-2 bg-nicora-sage-light hover:bg-nicora-teal-light text-nicora-title font-semibold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-colors min-h-[38px] cursor-pointer"
                          >
                            <Edit3 size={13} />
                            <span>Modifica</span>
                          </button>

                          <div className="relative">
                            <button
                              type="button"
                              onClick={() =>
                                setOpenActionMenuId(openActionMenuId === emp.id ? null : emp.id)
                              }
                              aria-label={`Altre azioni per ${emp.name}`}
                              aria-expanded={openActionMenuId === emp.id}
                              className="w-10 h-[38px] rounded-xl bg-white hover:bg-nicora-sage-light text-nicora-title border border-nicora-sage-border flex items-center justify-center transition-colors active:scale-95 cursor-pointer"
                              title="Altre azioni"
                            >
                              <MoreHorizontal size={16} />
                            </button>

                            {openActionMenuId === emp.id && (
                              <>
                                <div
                                  className="fixed inset-0 z-30"
                                  onClick={() => setOpenActionMenuId(null)}
                                />
                                <div className="absolute right-0 top-11 z-40 w-48 rounded-2xl bg-white border border-nicora-sage-border shadow-modal p-1.5 flex flex-col gap-0.5 animate-in fade-in zoom-in-95 duration-150">
                                  {!emp.isOwner && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenActionMenuId(null);
                                        setEmployeeToResetPin(emp);
                                      }}
                                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-xs font-semibold text-neutral-700 hover:bg-amber-50 hover:text-amber-900 transition-colors cursor-pointer"
                                    >
                                      <KeyRound
                                        size={14}
                                        className={hasCustomPinSet(emp) ? 'text-amber-600' : 'text-neutral-400'}
                                      />
                                      <span>Reset PIN (1234)</span>
                                    </button>
                                  )}

                                  {isArchived ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenActionMenuId(null);
                                        onArchiveEmployee(emp.id, true);
                                      }}
                                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-xs font-semibold text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer"
                                    >
                                      <RefreshCw size={14} />
                                      <span>Riattiva collaboratore</span>
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenActionMenuId(null);
                                        onArchiveEmployee(emp.id, false);
                                      }}
                                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-xs font-semibold text-amber-800 hover:bg-amber-50 transition-colors cursor-pointer"
                                    >
                                      <UserX size={14} />
                                      <span>Archivia cessato</span>
                                    </button>
                                  )}

                                  {onDeleteEmployee && (
                                    <>
                                      <div className="my-1 border-t border-neutral-100" />
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setOpenActionMenuId(null);
                                          setEmployeeToDelete(emp);
                                        }}
                                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-xs font-semibold text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                                      >
                                        <Trash2 size={14} />
                                        <span>Elimina definitivamente</span>
                                      </button>
                                    </>
                                  )}
                                </div>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Riga 2: Griglia Competenze 1–10 sui Reparti */}
                    <div>
                      <span className="text-[11px] font-semibold text-nicora-muted block mb-2">
                        Competenze reparto (1–10)
                      </span>
                      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-7 gap-2 text-center">
                        {getLocationDepartments(emp.locationId, true).map((dept) => {
                          const score = currentScores[dept] ?? 5;
                          const deptShort =
                            dept === 'Serra Calda'
                              ? 'S. Calda'
                              : dept === 'Serra Fredda'
                              ? 'S. Fredda'
                              : dept === 'Area Tecnica'
                              ? 'Area Tec.'
                              : dept;

                          return (
                            <div
                              key={dept}
                              className="bg-nicora-sage-light/60 rounded-xl p-2 flex flex-col items-center justify-between"
                            >
                              <span
                                className="text-[11px] font-bold text-neutral-700 truncate w-full"
                                title={dept}
                              >
                                {deptShort}
                              </span>

                              <div className="my-1.5 flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleScoreChange(emp.id, dept, score - 1)}
                                  className="w-6 h-6 rounded-lg bg-white border border-neutral-300 hover:bg-neutral-100 text-xs font-bold text-neutral-700 flex items-center justify-center active:scale-90 shadow-sm"
                                >
                                  -
                                </button>

                                <span
                                  className={`w-7 h-7 rounded-lg border flex items-center justify-center text-xs shadow-sm ${getScoreBadgeClass(
                                    score
                                  )}`}
                                >
                                  {score}
                                </span>

                                <button
                                  type="button"
                                  onClick={() => handleScoreChange(emp.id, dept, score + 1)}
                                  className="w-6 h-6 rounded-lg bg-white border border-neutral-300 hover:bg-neutral-100 text-xs font-bold text-neutral-700 flex items-center justify-center active:scale-90 shadow-sm"
                                >
                                  +
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* --- VISTA 2: REPORT ORE MESE & EXPORT PAGHE --- */}
        {activeSubView === 'monthly-report' && (
          <div className="space-y-4">
            {/* Barra Controlli Mese & Azioni di Esportazione */}
            <div className="bg-white rounded-3xl p-4 sm:p-6 border border-nicora-sage-border shadow-clean space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                {/* Selettore Mese Navigabile */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePrevMonth}
                    className="p-2 sm:px-3 sm:py-2 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-bold text-xs flex items-center gap-1 transition-all active:scale-95 min-h-[40px]"
                    title="Mese precedente"
                  >
                    <ChevronLeft size={16} />
                    <span className="hidden sm:inline">Mese Prec.</span>
                  </button>

                  <div className="flex items-center gap-2 bg-nicora-teal-light border border-nicora-teal-border/40 px-3.5 py-2 rounded-xl min-h-[40px]">
                    <Calendar size={16} className="text-nicora-teal flex-shrink-0" />
                    <span className="font-bold text-sm text-nicora-title tracking-tight">
                      {monthlySummary.monthLabel}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={handleNextMonth}
                    className="p-2 sm:px-3 sm:py-2 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-bold text-xs flex items-center gap-1 transition-all active:scale-95 min-h-[40px]"
                    title="Mese successivo"
                  >
                    <span className="hidden sm:inline">Mese Succ.</span>
                    <ChevronRight size={16} />
                  </button>

                  <button
                    type="button"
                    onClick={handleCurrentMonth}
                    className="text-[11px] font-bold text-neutral-500 hover:text-nicora-teal underline ml-1 cursor-pointer"
                  >
                    Oggi
                  </button>
                </div>

                {/* Pulsanti Export Rapidi */}
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => exportMonthlyReportCSV(monthlySummary, locationName)}
                    className="flex-1 sm:flex-initial bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-4 py-2.5 rounded-xl shadow-sm flex items-center justify-center gap-1.5 transition-all active:scale-95 min-h-[40px]"
                    title="Esporta foglio calcolo compatibile Excel con UTF-8 BOM"
                  >
                    <FileSpreadsheet size={16} />
                    <span>Scarica CSV Excel</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => printMonthlyReport(monthlySummary, locationName)}
                    className="flex-1 sm:flex-initial bg-neutral-800 hover:bg-black text-white font-bold text-xs px-4 py-2.5 rounded-xl shadow-sm flex items-center justify-center gap-1.5 transition-all active:scale-95 min-h-[40px]"
                    title="Stampa o salva in PDF formato A4 orizzontale"
                  >
                    <Printer size={16} />
                    <span>Stampa / PDF A4</span>
                  </button>
                </div>
              </div>

              {/* KPI Cards di Sintesi del Mese */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-2 border-t border-neutral-100">
                <div className="bg-emerald-50/60 p-3 rounded-2xl border border-emerald-100">
                  <span className="text-[10px] uppercase font-bold text-emerald-700 block">
                    Ore Lavorate Totali
                  </span>
                  <span className="text-xl font-bold text-emerald-900">
                    {monthlySummary.totalWorkedHours}h
                  </span>
                  <span className="text-[10px] text-emerald-600 block mt-0.5">
                    {monthlySummary.totalPresenceDays} presenze effettive
                  </span>
                </div>

                <div className="bg-rose-50/60 p-3 rounded-2xl border border-rose-100">
                  <span className="text-[10px] uppercase font-bold text-rose-700 block">
                    Presidio Cassa
                  </span>
                  <span className="text-xl font-bold text-rose-900">
                    {monthlySummary.departmentTotals.Cassa ?? 0}h
                  </span>
                  <span className="text-[10px] text-rose-600 block mt-0.5">
                    {monthlySummary.totalWorkedHours > 0
                      ? `${Math.round(
                          ((monthlySummary.departmentTotals.Cassa ?? 0) /
                            monthlySummary.totalWorkedHours) *
                            100
                        )}% del totale`
                      : '-'}
                  </span>
                </div>

                <div className="bg-pink-50/60 p-3 rounded-2xl border border-pink-100">
                  <span className="text-[10px] uppercase font-bold text-pink-700 block">
                    Fioreria &amp; Decor
                  </span>
                  <span className="text-xl font-bold text-pink-900">
                    {Math.round(
                      ((monthlySummary.departmentTotals.Fioreria ?? 0) +
                        (monthlySummary.departmentTotals.Decor ?? 0)) *
                        10
                    ) / 10}
                    h
                  </span>
                  <span className="text-[10px] text-pink-600 block mt-0.5">
                    Fio: {monthlySummary.departmentTotals.Fioreria ?? 0}h • Dec:{' '}
                    {monthlySummary.departmentTotals.Decor ?? 0}h
                  </span>
                </div>

                <div className="bg-sky-50/60 p-3 rounded-2xl border border-sky-100">
                  <span className="text-[10px] uppercase font-bold text-sky-700 block">
                    Serre (C+F)
                  </span>
                  <span className="text-xl font-bold text-sky-900">
                    {Math.round(
                      ((monthlySummary.departmentTotals['Serra Calda'] ?? 0) +
                        (monthlySummary.departmentTotals['Serra Fredda'] ?? 0)) *
                        10
                    ) / 10}
                    h
                  </span>
                  <span className="text-[10px] text-sky-600 block mt-0.5">
                    Calda: {monthlySummary.departmentTotals['Serra Calda'] ?? 0}h • Fredda:{' '}
                    {monthlySummary.departmentTotals['Serra Fredda'] ?? 0}h
                  </span>
                </div>

                <div className="col-span-2 sm:col-span-1 bg-sky-50/60 p-3 rounded-2xl border border-sky-100">
                  <span className="text-[10px] uppercase font-bold text-sky-700 block">
                    Ferie &amp; Malattie
                  </span>
                  <span className="text-xl font-bold text-sky-900">
                    {monthlySummary.totalLeaveDays + monthlySummary.totalSickDays} gg
                  </span>
                  <span className="text-[10px] text-sky-600 block mt-0.5">
                    {monthlySummary.totalLeaveHours}h figurative
                  </span>
                </div>
              </div>
            </div>

            {/* Banner Avviso Copertura Parziale Mese */}
            {monthlySummary.coverage?.coverageWarning && (
              <div className="bg-amber-50/90 border border-amber-200 rounded-3xl p-4 sm:p-5 flex items-start gap-3.5 text-amber-900 shadow-clean animate-in fade-in duration-200">
                <div className="p-2 bg-amber-100 text-amber-700 rounded-xl shrink-0 mt-0.5">
                  <AlertTriangle size={20} />
                </div>
                <div className="text-xs space-y-1">
                  <h4 className="font-bold text-amber-950 text-sm">
                    Attenzione sulla copertura dei turni di {monthlySummary.monthLabel}
                  </h4>
                  <p className="text-amber-800 leading-relaxed font-medium">
                    {monthlySummary.coverage.coverageWarning}
                  </p>
                </div>
              </div>
            )}

            {/* Dettaglio Collaboratori per il Mese */}
            {monthlySummary.totalWorkedHours === 0 && monthlySummary.totalLeaveDays === 0 ? (
              <div className="bg-white rounded-3xl p-8 text-center text-neutral-400 border border-nicora-sage-border shadow-clean space-y-2">
                <Calendar size={36} className="mx-auto text-neutral-300" />
                <p className="font-bold text-sm text-neutral-700">
                  Nessun turno registrato per {monthlySummary.monthLabel} a {locationName}
                </p>
                <p className="text-xs text-neutral-500 max-w-md mx-auto">
                  Genera o pianifica i turni dal tab <strong>Pianificatore</strong> per questo mese per visualizzare automaticamente la ripartizione per reparto e il consuntivo ore per il consulente del lavoro.
                </p>
              </div>
            ) : (
              <>
                {/* TABELLA DESKTOP */}
                <div className="hidden lg:block bg-white rounded-3xl border border-nicora-sage-border shadow-clean overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-neutral-50/90 border-b border-neutral-200 text-[11px] font-bold text-neutral-600 uppercase tracking-wider">
                          <th className="py-3.5 px-4">Collaboratore</th>
                          <th className="py-3.5 px-3">Ruolo / Contr.</th>
                          <th className="py-3.5 px-3 text-center">Presenze / Riposi</th>
                          <th className="py-3.5 px-3 text-center">Cassa</th>
                          <th className="py-3.5 px-3 text-center">Fioreria</th>
                          <th className="py-3.5 px-3 text-center">Decor</th>
                          <th className="py-3.5 px-3 text-center">S. Calda</th>
                          <th className="py-3.5 px-3 text-center">S. Fredda</th>
                          <th className="py-3.5 px-3 text-center">Emporio</th>
                          <th className="py-3.5 px-3 text-right">Tot. Ore Sede</th>
                          <th className="py-3.5 px-3 text-right">Ferie/Mal.</th>
                          <th className="py-3.5 px-4 text-left">Dettaglio Mobilità</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-100 font-medium">
                        {monthlySummary.employeeSummaries
                          .filter(
                            (s) =>
                              s.employee.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                              s.employee.role.toLowerCase().includes(searchQuery.toLowerCase())
                          )
                          .map((s) => (
                            <tr
                              key={s.employee.id}
                              className="hover:bg-neutral-50/80 transition-colors"
                            >
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-2.5">
                                  <span className="w-8 h-8 rounded-lg bg-nicora-teal-light text-nicora-teal font-bold text-xs flex items-center justify-center flex-shrink-0">
                                    {s.employee.avatar}
                                  </span>
                                  <div>
                                    <span className="font-bold text-neutral-900 block truncate max-w-[140px]">
                                      {s.employee.name}
                                    </span>
                                    <div className="flex items-center gap-1 mt-0.5">
                                      {s.isMobile && (
                                        <span className="text-[9px] font-bold bg-orange-100 text-orange-800 px-1.5 py-0.5 rounded border border-orange-200">
                                          Mobile
                                        </span>
                                      )}
                                      {s.employee.isActive === false && (
                                        <span className="text-[9px] text-neutral-400">
                                          Archiviato
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </td>

                              <td className="py-3 px-3">
                                <span className="font-semibold text-neutral-700 block">
                                  {s.employee.role}
                                </span>
                                <span className="text-[10px] text-neutral-500 font-bold">
                                  {s.employee.contractHours || 40}h/sett
                                </span>
                              </td>

                              <td className="py-3 px-3 text-center text-[11px]">
                                <span className="font-bold text-emerald-700">
                                  {s.daysCount.presence}p
                                </span>
                                <span className="text-neutral-400 mx-1">•</span>
                                <span className="text-neutral-500">{s.daysCount.rest}r</span>
                                {(s.daysCount.leave > 0 || s.daysCount.sick > 0) && (
                                  <>
                                    <span className="text-neutral-400 mx-1">•</span>
                                    <span className="text-sky-700 font-bold">
                                      {s.daysCount.leave + s.daysCount.sick}f
                                    </span>
                                  </>
                                )}
                              </td>

                              <td className="py-3 px-3 text-center">
                                {(s.departmentHours.Cassa ?? 0) > 0 ? (
                                  <span className="bg-rose-50 text-rose-700 font-bold px-2 py-0.5 rounded-md border border-rose-200">
                                    {s.departmentHours.Cassa}h
                                  </span>
                                ) : (
                                  <span className="text-neutral-300">-</span>
                                )}
                              </td>

                              <td className="py-3 px-3 text-center">
                                {(s.departmentHours.Fioreria ?? 0) > 0 ? (
                                  <span className="bg-pink-50 text-pink-700 font-bold px-2 py-0.5 rounded-md border border-pink-200">
                                    {s.departmentHours.Fioreria}h
                                  </span>
                                ) : (
                                  <span className="text-neutral-300">-</span>
                                )}
                              </td>

                              <td className="py-3 px-3 text-center">
                                {(s.departmentHours.Decor ?? 0) > 0 ? (
                                  <span className="bg-sky-50 text-sky-700 font-bold px-2 py-0.5 rounded-md border border-sky-200">
                                    {s.departmentHours.Decor}h
                                  </span>
                                ) : (
                                  <span className="text-neutral-300">-</span>
                                )}
                              </td>

                              <td className="py-3 px-3 text-center">
                                {(s.departmentHours['Serra Calda'] ?? 0) > 0 ? (
                                  <span className="bg-emerald-50 text-emerald-700 font-bold px-2 py-0.5 rounded-md border border-emerald-200">
                                    {s.departmentHours['Serra Calda']}h
                                  </span>
                                ) : (
                                  <span className="text-neutral-300">-</span>
                                )}
                              </td>

                              <td className="py-3 px-3 text-center">
                                {(s.departmentHours['Serra Fredda'] ?? 0) > 0 ? (
                                  <span className="bg-sky-50 text-sky-700 font-bold px-2 py-0.5 rounded-md border border-sky-200">
                                    {s.departmentHours['Serra Fredda']}h
                                  </span>
                                ) : (
                                  <span className="text-neutral-300">-</span>
                                )}
                              </td>

                              <td className="py-3 px-3 text-center">
                                {((s.departmentHours.Emporio ?? 0) + (s.departmentHours['Area Tecnica'] ?? 0)) > 0 ? (
                                  <span className="bg-amber-50 text-amber-800 font-bold px-2 py-0.5 rounded-md border border-amber-200">
                                    {(s.departmentHours.Emporio ?? 0) + (s.departmentHours['Area Tecnica'] ?? 0)}h
                                  </span>
                                ) : (
                                  <span className="text-neutral-300">-</span>
                                )}
                              </td>

                              <td className="py-3 px-3 text-right">
                                <span className="font-bold text-nicora-teal text-sm">
                                  {s.workedHours}h
                                </span>
                              </td>

                              <td className="py-3 px-3 text-right">
                                {s.leaveHours > 0 ? (
                                  <span className="font-bold text-sky-700">{s.leaveHours}h</span>
                                ) : (
                                  <span className="text-neutral-300">-</span>
                                )}
                              </td>

                              <td className="py-3 px-4 text-left text-xs">
                                {s.isMobile ? (
                                  <div className="leading-tight">
                                    <span className="font-bold text-neutral-800 text-[11px] block">
                                      {s.workedHours}h a {locationName}
                                    </span>
                                    <span className="text-[10px] text-neutral-500">
                                      {s.otherLocationHours}h a {s.otherLocationName} (vedi report sede)
                                    </span>
                                  </div>
                                ) : (
                                  <span className="text-neutral-400 text-[11px]">Sede fissa</span>
                                )}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                      <tfoot>
                        <tr className="bg-neutral-100 border-t-2 border-nicora-teal font-bold text-neutral-900 text-xs">
                          <td className="py-3 px-4" colSpan={3}>
                            TOTALE PUNTO VENDITA ({monthlySummary.totalPresenceDays} presenze)
                          </td>
                          <td className="py-3 px-3 text-center text-rose-800">
                            {monthlySummary.departmentTotals.Cassa ?? 0}h
                          </td>
                          <td className="py-3 px-3 text-center text-pink-800">
                            {monthlySummary.departmentTotals.Fioreria ?? 0}h
                          </td>
                          <td className="py-3 px-3 text-center text-sky-800">
                            {monthlySummary.departmentTotals.Decor ?? 0}h
                          </td>
                          <td className="py-3 px-3 text-center text-emerald-800">
                            {monthlySummary.departmentTotals['Serra Calda'] ?? 0}h
                          </td>
                          <td className="py-3 px-3 text-center text-sky-800">
                            {monthlySummary.departmentTotals['Serra Fredda'] ?? 0}h
                          </td>
                          <td className="py-3 px-3 text-center text-amber-800">
                            {((monthlySummary.departmentTotals.Emporio ?? 0) + (monthlySummary.departmentTotals['Area Tecnica'] ?? 0))}h
                          </td>
                          <td className="py-3 px-3 text-right text-nicora-teal text-sm">
                            {monthlySummary.totalWorkedHours}h
                          </td>
                          <td className="py-3 px-3 text-right text-sky-800">
                            {monthlySummary.totalLeaveHours}h
                          </td>
                          <td className="py-3 px-4 text-left text-neutral-500 text-[11px] font-medium">-</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>

                {/* SCHEDE MOBILE-FIRST */}
                <div className="lg:hidden space-y-3">
                  {monthlySummary.employeeSummaries
                    .filter(
                      (s) =>
                        s.employee.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                        s.employee.role.toLowerCase().includes(searchQuery.toLowerCase())
                    )
                    .map((s) => (
                      <div
                        key={s.employee.id}
                        className="bg-white rounded-2xl p-4 border border-nicora-sage-border shadow-clean space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2 border-b border-neutral-100 pb-2.5">
                          <div className="flex items-center gap-2.5">
                            <span className="w-10 h-10 rounded-xl bg-nicora-teal-light text-nicora-teal font-bold text-xs flex items-center justify-center">
                              {s.employee.avatar}
                            </span>
                            <div>
                              <div className="flex items-center gap-1.5">
                                <h4 className="font-bold text-sm text-nicora-title leading-tight">
                                  {s.employee.name}
                                </h4>
                                {s.isMobile && (
                                  <span className="text-[9px] font-bold bg-orange-100 text-orange-800 px-1.5 py-0.5 rounded border border-orange-200">
                                    Mobile
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] text-neutral-500 font-medium">
                                {s.employee.role} • Contratto <strong>{s.employee.contractHours || 40}h/sett</strong>
                              </span>
                            </div>
                          </div>

                          <div className="text-right">
                            <span className="text-sm font-bold text-nicora-teal block">
                              {s.workedHours}h
                            </span>
                            <span className="text-[10px] text-neutral-400">a {locationName}</span>
                          </div>
                        </div>

                        {s.isMobile && (
                          <div className="text-[11px] text-orange-900 bg-orange-50/80 rounded-xl p-2.5 border border-orange-200/80 leading-snug">
                            <strong>Personale Mobile:</strong> ha effettuato <strong>{s.workedHours}h</strong> a {locationName} e <strong>{s.otherLocationHours}h</strong> a {s.otherLocationName}. Per il dettaglio delle ore svolte a {s.otherLocationName}, consulta il report di tale sede.
                          </div>
                        )}

                        {/* Riepilogo Giorni */}
                        <div className="grid grid-cols-4 gap-1.5 text-center text-[10px]">
                          <div className="bg-emerald-50 p-1.5 rounded-lg border border-emerald-100">
                            <span className="text-emerald-700 font-bold block">Presenze</span>
                            <span className="font-bold text-emerald-900 text-xs">
                              {s.daysCount.presence}gg
                            </span>
                          </div>
                          <div className="bg-neutral-50 p-1.5 rounded-lg border border-neutral-200">
                            <span className="text-neutral-500 font-bold block">Riposi</span>
                            <span className="font-bold text-neutral-800 text-xs">
                              {s.daysCount.rest}gg
                            </span>
                          </div>
                          <div className="bg-sky-50 p-1.5 rounded-lg border border-sky-100">
                            <span className="text-sky-700 font-bold block">Ferie</span>
                            <span className="font-bold text-sky-900 text-xs">
                              {s.daysCount.leave}gg
                            </span>
                          </div>
                          <div className="bg-rose-50 p-1.5 rounded-lg border border-rose-100">
                            <span className="text-rose-700 font-bold block">Malattie</span>
                            <span className="font-bold text-rose-900 text-xs">
                              {s.daysCount.sick}gg
                            </span>
                          </div>
                        </div>

                        {/* Ripartizione Ore per Reparto */}
                        <div>
                          <span className="text-[10px] font-bold uppercase text-neutral-400 block mb-1">
                            Ore per Reparto ({locationName}):
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {ALL_DEPARTMENTS.map((dept) => {
                              const h = s.departmentHours[dept];
                              if (!h || h === 0) return null;
                              return (
                                <span
                                  key={dept}
                                  className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-neutral-100 text-neutral-700 border border-neutral-200"
                                >
                                  <strong>{dept}:</strong> {h}h
                                </span>
                              );
                            })}
                            {s.workedHours === 0 && (
                              <span className="text-neutral-400 text-xs italic">
                                Nessun turno registrato in questa sede
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Footer Totali Collaboratore */}
                        <div className="pt-2 border-t border-neutral-100 flex items-center justify-between text-xs font-bold text-neutral-700">
                          <div>
                            Ore Sede:{' '}
                            <strong className="text-nicora-teal">{s.workedHours}h</strong>
                          </div>
                          <div>
                            {s.leaveHours > 0 ? (
                              <span className="text-sky-700">
                                Ferie/Malattie: <strong>{s.leaveHours}h</strong>
                              </span>
                            ) : (
                              <span className="text-neutral-400">Nessuna assenza</span>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* --- MODALE NUOVO / MODIFICA ANAGRAFICA (Senza PIN visibile/modificabile dal datore di lavoro) --- */}
        {isNewModalOpen && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 animate-in fade-in duration-150">
            <div className="w-full max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden animate-in slide-in-from-bottom duration-200 max-h-[92vh] flex flex-col">
              <div className="bg-nicora-teal text-white p-4 sm:p-5 flex items-center justify-between flex-shrink-0">
                <div className="flex items-center gap-2">
                  <Users size={20} className="text-nicora-orange" />
                  <h3 className="font-bold text-base sm:text-lg">
                    {editingEmployee
                      ? `Modifica: ${editingEmployee.name}`
                      : 'Nuovo Assunto / Collaboratore'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsNewModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
                >
                  <X size={18} />
                </button>
              </div>

              <form
                onSubmit={handleFormSubmit}
                className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs"
              >
                <div>
                  <label className="block font-bold text-neutral-800 mb-1">
                    Nome e Cognome / Riferimento:
                  </label>
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="Es. Elena Rossi o Elena R."
                    className="w-full bg-neutral-50 border border-nicora-sage-border rounded-xl px-3 py-2 text-sm font-semibold focus:ring-2 focus:ring-nicora-teal min-h-[44px]"
                    required
                  />
                </div>

                <div>
                  <label className="block font-bold text-neutral-800 mb-1.5 flex items-center gap-1.5">
                    <MapPin size={13} className="text-nicora-teal" />
                    <span>Sede di Riferimento:</span>
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, locationId: 'gazzada' })}
                      className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-bold transition-all ${
                        formData.locationId === 'gazzada'
                          ? 'bg-nicora-teal text-white border-nicora-teal shadow-sm'
                          : 'bg-neutral-50 text-neutral-600 border-neutral-200 hover:bg-neutral-100'
                      }`}
                    >
                      <MapPin size={13} />
                      <span>Gazzada Schianno</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, locationId: 'varese' })}
                      className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-bold transition-all ${
                        formData.locationId === 'varese'
                          ? 'bg-nicora-teal text-white border-nicora-teal shadow-sm'
                          : 'bg-neutral-50 text-neutral-600 border-neutral-200 hover:bg-neutral-100'
                      }`}
                    >
                      <MapPin size={13} />
                      <span>Varese</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-neutral-800 mb-1">
                      Reparto Primario:
                    </label>
                    <div className="w-full bg-neutral-100 border border-nicora-sage-border rounded-xl px-3 py-2 text-xs font-bold text-nicora-teal flex items-center min-h-[44px]">
                      {computePrimaryRole(formData.skills, formData.locationId, formData.id, formData.name)}
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-neutral-800 mb-1">
                      Ore Contratto Settimanali:
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={50}
                      value={formData.contractHours}
                      onChange={(e) =>
                        setFormData({ ...formData, contractHours: Number(e.target.value) })
                      }
                      className="w-full bg-neutral-50 border border-nicora-sage-border rounded-xl px-3 py-2 text-sm font-semibold focus:ring-2 focus:ring-nicora-teal min-h-[44px]"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-neutral-800 mb-1">
                      Email Aziendale:
                    </label>
                    <input
                      type="email"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      placeholder="nome.cognome@nicoragarden.it"
                      className="w-full bg-neutral-50 border border-nicora-sage-border rounded-xl px-3 py-2 text-xs font-medium focus:ring-2 focus:ring-nicora-teal min-h-[44px]"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-neutral-800 mb-1">
                      Recapito Telefonico:
                    </label>
                    <input
                      type="tel"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      placeholder="+39 340 ..."
                      className="w-full bg-neutral-50 border border-nicora-sage-border rounded-xl px-3 py-2 text-xs font-medium focus:ring-2 focus:ring-nicora-teal min-h-[44px]"
                    />
                  </div>
                </div>

                {/* Matrice Competenze */}
                <div className="bg-neutral-50 p-3 rounded-2xl border border-neutral-200 space-y-2.5">
                  <label className="block font-bold text-neutral-800 text-xs flex items-center gap-1.5">
                    <Award size={14} className="text-amber-500" />
                    <span>Competenze per Reparto (1–10):</span>
                  </label>

                  <div className="space-y-2">
                    {getLocationDepartments(formData.locationId, true).map((dept) => {
                      const score = formData.skills[dept] ?? 5;
                      return (
                        <div key={dept} className="flex items-center justify-between gap-3 text-xs">
                          <span className="font-bold text-neutral-700 w-28 truncate">{dept}</span>
                          <input
                            type="range"
                            min={1}
                            max={10}
                            value={score}
                            onChange={(e) => {
                              const newSkills = { ...formData.skills, [dept]: Number(e.target.value) };
                              const autoRole = computePrimaryRole(newSkills, formData.locationId, formData.id, formData.name);
                              setFormData({
                                ...formData,
                                skills: newSkills,
                                role: autoRole,
                              });
                            }}
                            className="flex-1 accent-nicora-teal"
                          />
                          <span className="font-bold text-xs text-nicora-teal w-6 text-right">
                            {score}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="checkbox"
                    id="isManager"
                    checked={formData.isManager}
                    onChange={(e) => setFormData({ ...formData, isManager: e.target.checked })}
                    className="w-4 h-4 rounded text-nicora-teal accent-nicora-teal"
                  />
                  <label htmlFor="isManager" className="font-bold text-neutral-800 cursor-pointer">
                    Autorizza come Direzione / Manager (accesso a modifiche turni e approvazioni)
                  </label>
                </div>

                <div className="flex items-center gap-2 pt-1 bg-amber-50 p-2.5 rounded-xl border border-amber-200">
                  <input
                    type="checkbox"
                    id="isMobile"
                    checked={formData.isMobile}
                    onChange={(e) => setFormData({ ...formData, isMobile: e.target.checked })}
                    className="w-4 h-4 rounded text-amber-600 accent-amber-600"
                  />
                  <label htmlFor="isMobile" className="font-bold text-amber-900 cursor-pointer">
                    Collaboratore Mobile / Jolly (disponibile per trasferte nell&apos;altra sede in caso di deficit)
                  </label>
                </div>

                {/* Box Gestione PIN / Reset Credenziali (Visibile solo per collaboratori esistenti) */}
                {editingEmployee && !editingEmployee.isOwner && (
                  <div className="p-3.5 bg-neutral-50 rounded-2xl border border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5 font-bold text-neutral-800">
                        <KeyRound size={14} className="text-amber-600" />
                        <span>Stato PIN Personale:</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          hasCustomPinSet(editingEmployee)
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}>
                          {hasCustomPinSet(editingEmployee) ? 'Codice Personalizzato Attivo' : 'Predefinito (1234)'}
                        </span>
                      </div>
                      <p className="text-[11px] text-neutral-500">
                        Se il collaboratore ha dimenticato il suo codice, puoi ripristinare il PIN al valore iniziale 1234.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsNewModalOpen(false);
                        setEmployeeToResetPin(editingEmployee);
                      }}
                      className="px-3.5 py-2 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl shadow-sm flex items-center justify-center gap-1.5 transition-colors self-start sm:self-auto shrink-0"
                    >
                      <KeyRound size={13} />
                      <span>Reimposta a 1234</span>
                    </button>
                  </div>
                )}

                <div className="flex gap-2 pt-2">
                  {editingEmployee && onDeleteEmployee && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsNewModalOpen(false);
                        setEmployeeToDelete(editingEmployee);
                      }}
                      className="px-4 py-3 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold rounded-xl border border-rose-200 flex items-center justify-center gap-1.5 transition-colors min-h-[44px]"
                      title="Elimina definitivamente collaboratore"
                    >
                      <Trash2 size={16} />
                      <span>Elimina</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsNewModalOpen(false)}
                    className="flex-1 py-3 bg-neutral-100 text-neutral-700 font-bold rounded-xl hover:bg-neutral-200 transition-colors min-h-[44px]"
                  >
                    Annulla
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-3 bg-nicora-orange hover:bg-nicora-orange-hover text-white font-bold rounded-xl shadow-sm flex items-center justify-center gap-1.5 transition-transform active:scale-[0.98] min-h-[44px]"
                  >
                    <Check size={16} />
                    <span>{editingEmployee ? 'Salva Modifiche' : 'Crea Collaboratore'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal Conferma Reset PIN Collaboratore */}
        {employeeToResetPin && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150">
            <div className="w-full max-w-sm bg-white rounded-3xl shadow-2xl border border-nicora-sage-border overflow-hidden animate-in zoom-in-95 duration-200">
              <div className="bg-amber-500 text-white p-5 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center">
                    <KeyRound size={20} />
                  </div>
                  <div>
                    <h3 className="font-bold text-base leading-tight">Reimposta PIN</h3>
                    <p className="text-[11px] text-amber-100">Sblocco accesso collaboratore</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEmployeeToResetPin(null)}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs">
                <p className="text-neutral-700 leading-relaxed">
                  Sei sicuro di voler reimpostare il PIN di <strong>{employeeToResetPin.name}</strong> al codice predefinito provvisorio <strong className="font-mono text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">1234</strong>?
                </p>

                <div className="text-[11px] text-neutral-600 bg-neutral-50 p-3 rounded-2xl border border-neutral-200 space-y-1">
                  <p className="font-bold text-neutral-800">Cosa accadrà dopo il reset:</p>
                  <ul className="list-disc list-inside space-y-0.5 pl-1">
                    <li>La modifica viene salvata subito nel cloud Supabase.</li>
                    <li>Il collaboratore potrà accedere inserendo subito <code className="font-mono font-bold">1234</code>.</li>
                    <li>Potrà scegliere un nuovo PIN riservato dal proprio profilo.</li>
                  </ul>
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEmployeeToResetPin(null)}
                    className="flex-1 py-2.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-bold rounded-xl transition-colors text-xs"
                  >
                    Annulla
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmResetPin}
                    className="flex-1 py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl shadow-sm transition-transform active:scale-[0.98] text-xs flex items-center justify-center gap-1.5"
                  >
                    <Check size={14} />
                    <span>Reimposta a 1234</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Modal Conferma Eliminazione Definitiva */}
        {employeeToDelete && onDeleteEmployee && (
          <div className="fixed inset-0 z-50 bg-neutral-900/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
            <div className="bg-white rounded-3xl shadow-2xl border border-neutral-200 max-w-md w-full p-6 space-y-5">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                  <AlertTriangle size={22} />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="text-lg font-bold text-neutral-900">
                    Eliminare definitivamente {employeeToDelete.name}?
                  </h3>
                  <p className="text-xs text-neutral-600 mt-1 leading-relaxed">
                    Questa azione rimuoverà in modo permanente il collaboratore e tutti i suoi turni e richieste associati. Se vuoi conservare lo storico dei turni passati usa invece il tasto <strong>Archivia</strong>.
                  </p>
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEmployeeToDelete(null)}
                  className="flex-1 py-2.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-bold text-sm rounded-xl transition-colors"
                >
                  Annulla
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteEmployee(employeeToDelete.id);
                    setEmployeeToDelete(null);
                  }}
                  className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm rounded-xl shadow-sm flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Trash2 size={16} />
                  <span>Elimina Definitivamente</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
};
export default StaffPersonnel;
