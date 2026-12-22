import { normalizePin } from '../../domain/pin';
import React, { useState } from 'react';
import { NicoraLogo } from '../NicoraLogo';
import { InstallPWAButton } from '../InstallPWAButton';
import { LOCATIONS } from '../../domain/mockData';
import { Employee, LocationId, UserSession } from '../../domain/types';
import { AlertCircle, Check, ChevronDown, FileText, HelpCircle, KeyRound, LogOut, MapPin, RefreshCw, X } from 'lucide-react';
import { forceAppUpdate } from '../../services/appUpdateService';
import { isSupabaseConfigured } from '../../services/supabaseClient';
import { changeCloudEmployeePin, changeCloudManagerPassword } from '../../services/supabaseService';

interface AppHeaderProps {
  session: UserSession;
  onLogout: () => void;
  isManagerMode: boolean;
  onToggleManagerMode: () => void;
  activeLocation: LocationId;
  onChangeLocation: (loc: LocationId) => void;
  employees?: Employee[];
  onSaveEmployee?: (emp: Employee) => void;
  onOpenTutorial?: () => void;
  onOpenPageTutorial?: () => void;
  onRefreshShifts?: () => Promise<void> | void;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  session,
  onLogout,
  activeLocation,
  onChangeLocation,
  employees = [],
  onSaveEmployee,
  onOpenTutorial,
  onOpenPageTutorial,
  onRefreshShifts,
}) => {
  const isManagerAccount = Boolean(
    session.role === 'manager' || session.user.isManager || session.user.isOwner
  );
  const isOwnerAccount = Boolean(session.user.isOwner);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefresh = async () => {
    if (!onRefreshShifts || isRefreshing) return;
    setIsRefreshing(true);
    try {
      await onRefreshShifts();
    } finally {
      setTimeout(() => setIsRefreshing(false), 500);
    }
  };

  // Stato Modale Cambio PIN / Password
  const [isPinModalOpen, setIsPinModalOpen] = useState(false);
  const [currentPinInput, setCurrentPinInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [pinSuccess, setPinSuccess] = useState('');

  const handleOpenPinModal = () => {
    setCurrentPinInput('');
    setNewPinInput('');
    setConfirmPinInput('');
    setPinError('');
    setPinSuccess('');
    setIsPinModalOpen(true);
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError('');
    setPinSuccess('');

    if (newPinInput.length < 4) {
      setPinError(
        isOwnerAccount
          ? 'La nuova password deve contenere almeno 4 caratteri'
          : 'Il nuovo PIN deve contenere almeno 4 cifre'
      );
      return;
    }

    if (newPinInput !== confirmPinInput) {
      setPinError(
        isOwnerAccount
          ? 'Le due password inserite non coincidono'
          : 'I due PIN inseriti non coincidono'
      );
      return;
    }

    const currentUser =
      employees.find((emp) => emp.id === session.user.id) || session.user;
    const defaultSecret = isOwnerAccount ? 'admin' : '1234';

    if (isSupabaseConfigured) {
      const rpcRes = isOwnerAccount
        ? await changeCloudManagerPassword(currentPinInput, newPinInput)
        : await changeCloudEmployeePin(currentUser.id, currentPinInput, newPinInput);

      if (!rpcRes.success) {
        setPinError(
          rpcRes.error ||
            (isOwnerAccount
              ? 'La password attuale inserita non è corretta'
              : 'Il PIN attuale inserito non è corretto')
        );
        return;
      }
    } else {
      const actualSecret = currentUser.password || session.user.password || defaultSecret;
      const validCurrentSecrets = isOwnerAccount
        ? [actualSecret, 'admin']
        : [normalizePin(actualSecret)];

      if (!validCurrentSecrets.includes(currentPinInput)) {
        setPinError(
          isOwnerAccount
            ? 'La password attuale inserita non è corretta'
            : 'Il PIN attuale inserito non è corretto'
        );
        return;
      }
    }

    if (onSaveEmployee) {
      onSaveEmployee({
        ...currentUser,
        password: newPinInput,
        hasCustomPin: newPinInput !== defaultSecret && newPinInput !== '123',
      });
    }

    setPinSuccess(
      isOwnerAccount ? 'Password modificata con successo!' : 'PIN modificato con successo!'
    );
    setTimeout(() => {
      setIsPinModalOpen(false);
      setPinSuccess('');
    }, 1500);
  };

  return (
    <>
      <header className="hidden md:block sticky top-0 z-30 bg-nicora-teal-dark text-white shadow-clean border-b border-white/10 pt-safe">
        {/* Top Main Navigation Bar */}
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 flex items-center justify-between">
          
          {/* Brand Logo & Name */}
          <div className="flex items-center gap-3">
            <NicoraLogo size={30} variant="white" />
            <div className="hidden sm:flex flex-col border-l border-white/20 pl-3">
              <span className="text-[10px] uppercase font-bold tracking-[0.16em] text-nicora-orange-light leading-tight">
                Nicora Garden
              </span>
              <span className="text-[11px] font-serif text-white/90 leading-tight">
                Gestione Turni
              </span>
            </div>
          </div>

          {/* Center: Sede Switcher */}
          <div className="flex items-center gap-1 bg-black/25 p-1 rounded-full border border-white/10 shadow-inner">
            {LOCATIONS.map((loc) => {
              const isActive = loc.id === activeLocation;

              return (
                <button
                  key={loc.id}
                  onClick={() => onChangeLocation(loc.id)}
                  className={`flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-semibold transition-all ${
                    isActive
                      ? 'bg-nicora-orange text-white shadow-sm'
                      : 'text-white/70 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <MapPin size={12} className={isActive ? 'text-white' : 'text-white/60'} />
                  <span>{loc.shortName}</span>
                </button>
              );
            })}
          </div>

          {/* Right Action Tools & User Profile Dropdown */}
          <div className="flex items-center gap-2">
            {(onOpenPageTutorial || onOpenTutorial) && (
              <button
                type="button"
                onClick={onOpenPageTutorial || onOpenTutorial}
                className="w-8 h-8 rounded-full bg-black/20 hover:bg-black/30 active:scale-95 text-white flex items-center justify-center transition-all border border-white/10 backdrop-blur-sm cursor-pointer shadow-sm"
                title="Guida rapida per questa pagina"
                aria-label="Guida di questa pagina"
              >
                <HelpCircle size={15} className="text-emerald-200" />
              </button>
            )}

            {onRefreshShifts && (
              <button
                type="button"
                onClick={handleRefresh}
                disabled={isRefreshing}
                className="w-8 h-8 rounded-full bg-black/20 hover:bg-black/30 active:scale-95 text-white flex items-center justify-center transition-all border border-white/10 backdrop-blur-sm disabled:opacity-60 cursor-pointer shadow-sm"
                title="Sincronizza e aggiorna i turni dal server"
              >
                <RefreshCw size={14} className={isRefreshing ? 'animate-spin text-nicora-orange' : 'text-emerald-200'} />
              </button>
            )}

            <InstallPWAButton />

            {/* User Profile Button with Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
                className="flex items-center gap-2.5 bg-black/20 hover:bg-black/30 px-3 py-1.5 rounded-full border border-white/10 transition-colors focus:outline-none"
                title="Profilo e opzioni sessione"
              >
                <div className="w-6 h-6 rounded-full bg-nicora-orange flex items-center justify-center text-[10px] font-bold text-white">
                  {session.user.avatar || session.user.name.slice(0, 2).toUpperCase()}
                </div>
                <div className="text-left leading-tight">
                  <span className="block text-xs font-semibold text-white truncate max-w-[130px]">
                    {session.user.name}
                  </span>
                  <span className="block text-[9px] text-nicora-teal-light/80 uppercase tracking-wider">
                    {isManagerAccount ? 'Responsabile' : session.user.role}
                  </span>
                </div>
                <ChevronDown
                  size={14}
                  className={`text-white/70 transition-transform duration-150 ${
                    isProfileMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isProfileMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setIsProfileMenuOpen(false)}
                  />
                  <div className="absolute right-0 top-12 z-50 w-60 rounded-2xl bg-white text-nicora-text p-2 shadow-modal border border-nicora-sage-border animate-in fade-in zoom-in-95 duration-150">
                    <div className="flex items-center gap-2.5 px-2.5 py-2 pb-2.5 border-b border-neutral-100">
                      <div className="w-9 h-9 rounded-full bg-nicora-teal-dark text-white flex items-center justify-center font-serif font-bold text-sm shrink-0">
                        {session.user.avatar || session.user.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="text-xs font-bold text-nicora-title truncate">
                          {session.user.name}
                        </span>
                        <span className="text-[11px] text-nicora-muted truncate">
                          {isManagerAccount ? 'Direzione / Responsabile' : `Reparto ${session.user.role}`}
                        </span>
                        <span className="text-[10px] text-nicora-orange font-semibold uppercase mt-0.5">
                          {activeLocation === 'gazzada' ? 'Sede Gazzada' : 'Sede Varese'}
                        </span>
                      </div>
                    </div>

                    <div className="pt-1.5 flex flex-col gap-0.5">
                      {onOpenTutorial && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsProfileMenuOpen(false);
                            onOpenTutorial();
                          }}
                          className="w-full flex items-center gap-2.5 py-2 px-2.5 rounded-xl text-left text-nicora-text hover:bg-nicora-sage-light text-xs font-medium transition-colors cursor-pointer"
                        >
                          <HelpCircle size={15} className="text-nicora-teal shrink-0" />
                          <span>Guida completa all&apos;app</span>
                        </button>
                      )}

                      <a
                        href="/manuale_istruzioni_app_turni.pdf"
                        download="Manuale_Istruzioni_Nicora_Garden.pdf"
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setIsProfileMenuOpen(false)}
                        className="w-full flex items-center gap-2.5 py-2 px-2.5 rounded-xl text-left text-nicora-text hover:bg-nicora-sage-light text-xs font-medium transition-colors cursor-pointer"
                      >
                        <FileText size={15} className="text-nicora-teal shrink-0" />
                        <span>Manuale completo (PDF)</span>
                      </a>

                      {onSaveEmployee && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsProfileMenuOpen(false);
                            handleOpenPinModal();
                          }}
                          className="w-full flex items-center gap-2.5 py-2 px-2.5 rounded-xl text-left text-nicora-text hover:bg-nicora-sage-light text-xs font-medium transition-colors cursor-pointer"
                        >
                          <KeyRound size={15} className="text-nicora-teal shrink-0" />
                          <span>{isOwnerAccount ? 'Modifica Password' : 'Modifica PIN'}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={async () => {
                          setIsProfileMenuOpen(false);
                          await forceAppUpdate();
                        }}
                        className="w-full flex items-center gap-2.5 py-2 px-2.5 rounded-xl text-left text-nicora-text hover:bg-nicora-sage-light text-xs font-medium transition-colors cursor-pointer"
                        title="Scarica l'ultima versione del codice mantenendo intatti login e dati"
                      >
                        <RefreshCw size={15} className="text-nicora-teal shrink-0" />
                        <span>Verifica aggiornamenti</span>
                      </button>

                      <div className="my-1 border-t border-neutral-100" />

                      <button
                        type="button"
                        onClick={() => {
                          setIsProfileMenuOpen(false);
                          onLogout();
                        }}
                        className="w-full flex items-center gap-2.5 py-2 px-2.5 rounded-xl text-left text-rose-700 hover:bg-rose-50 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <LogOut size={15} className="shrink-0" />
                        <span>Esci dalla sessione</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

        </div>
      </header>

      {/* Modal Cambio PIN / Password */}
      {isPinModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="bg-white rounded-3xl shadow-2xl border border-nicora-sage-border w-full max-w-md overflow-hidden">
            <div className="bg-nicora-teal text-white p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound size={20} className="text-amber-300" />
                <h3 className="font-serif text-base font-semibold">
                  {isOwnerAccount ? 'Modifica Password Direzione' : 'Modifica PIN Personale'}
                </h3>
              </div>
              <button onClick={() => setIsPinModalOpen(false)} className="text-white hover:opacity-80">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSavePin} className="p-5 space-y-4 text-xs">
              {pinError && (
                <div className="bg-rose-50 border border-rose-200 text-rose-800 p-3 rounded-xl flex items-center gap-2">
                  <AlertCircle size={16} className="text-rose-600 shrink-0" />
                  <span>{pinError}</span>
                </div>
              )}
              {pinSuccess && (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-3 rounded-xl flex items-center gap-2">
                  <Check size={16} className="text-emerald-600 shrink-0" />
                  <span>{pinSuccess}</span>
                </div>
              )}

              <div>
                <label className="block font-semibold text-neutral-700 mb-1">
                  {isOwnerAccount ? 'Password Attuale:' : 'PIN Attuale:'}
                </label>
                <input
                  type="password"
                  value={currentPinInput}
                  onChange={(e) => setCurrentPinInput(e.target.value)}
                  placeholder={isOwnerAccount ? 'Inserisci password attuale' : 'Inserisci PIN attuale'}
                  maxLength={isOwnerAccount ? 32 : 6}
                  className="w-full bg-neutral-50 border border-nicora-sage-border rounded-xl px-3.5 py-2.5 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-nicora-teal"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-neutral-700 mb-1">
                  {isOwnerAccount ? 'Nuova Password:' : 'Nuovo PIN (min. 4 cifre):'}
                </label>
                <input
                  type="password"
                  value={newPinInput}
                  onChange={(e) => setNewPinInput(e.target.value)}
                  placeholder={isOwnerAccount ? 'Nuova password riservata' : 'Nuovo PIN riservato'}
                  maxLength={isOwnerAccount ? 32 : 6}
                  className="w-full bg-neutral-50 border border-nicora-sage-border rounded-xl px-3.5 py-2.5 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-nicora-teal"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-neutral-700 mb-1">
                  {isOwnerAccount ? 'Conferma Nuova Password:' : 'Conferma Nuovo PIN:'}
                </label>
                <input
                  type="password"
                  value={confirmPinInput}
                  onChange={(e) => setConfirmPinInput(e.target.value)}
                  placeholder={isOwnerAccount ? 'Ripeti nuova password' : 'Ripeti nuovo PIN'}
                  maxLength={isOwnerAccount ? 32 : 6}
                  className="w-full bg-neutral-50 border border-nicora-sage-border rounded-xl px-3.5 py-2.5 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-nicora-teal"
                  required
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsPinModalOpen(false)}
                  className="px-4 py-2 text-neutral-600 font-bold hover:bg-neutral-100 rounded-xl"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-nicora-teal hover:bg-nicora-teal-hover text-white font-bold rounded-xl shadow-sm"
                >
                  {isOwnerAccount ? 'Salva Password' : 'Salva PIN'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};

