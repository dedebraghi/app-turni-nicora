import { normalizePin } from '../../domain/pin';
import React, { useState } from 'react';
import { Employee, LocationId } from '../../domain/types';
import { NicoraLogo } from '../NicoraLogo';
import { InstallPWAButton } from '../InstallPWAButton';
import { 
  AlertCircle, 
  Check, 
  FileText,
  HelpCircle,
  KeyRound, 
  LogOut, 
  RefreshCw,
  X 
} from 'lucide-react';
import { forceAppUpdate } from '../../services/appUpdateService';
import { isSupabaseConfigured } from '../../services/supabaseClient';
import { changeCloudEmployeePin, changeCloudManagerPassword } from '../../services/supabaseService';

export interface MobileHeaderProps {
  title: string;
  employee?: Employee;
  activeLocation: LocationId;
  onChangeLocation?: (loc: LocationId) => void;
  gazzadaStaffCount?: number;
  vareseStaffCount?: number;
  onLogout?: () => void;
  onSaveEmployee?: (emp: Employee) => void;
  onOpenTutorial?: () => void;
  onOpenPageTutorial?: () => void;
  onRefreshShifts?: () => Promise<void> | void;
}

export const MobileHeader: React.FC<MobileHeaderProps> = ({
  title,
  employee,
  activeLocation,
  onChangeLocation,
  gazzadaStaffCount = 10,
  vareseStaffCount = 16,
  onLogout,
  onSaveEmployee,
  onOpenTutorial,
  onOpenPageTutorial,
  onRefreshShifts,
}) => {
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

  // Stato Modale Cambio PIN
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

  const isManagerAccount = Boolean(employee?.isOwner || employee?.isManager);
  const isOwnerAccount = Boolean(employee?.isOwner);

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError('');
    setPinSuccess('');

    if (!employee) return;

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

    const defaultSecret = isOwnerAccount ? 'admin' : '1234';

    if (isSupabaseConfigured) {
      const rpcRes = isOwnerAccount
        ? await changeCloudManagerPassword(currentPinInput, newPinInput)
        : await changeCloudEmployeePin(employee.id, currentPinInput, newPinInput);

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
      const actualSecret = employee.password || defaultSecret;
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
        ...employee,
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

  const handleOpenTutorialClick = () => {
    setIsProfileMenuOpen(false);
    if (onOpenTutorial) {
      onOpenTutorial();
    } else {
      window.dispatchEvent(new CustomEvent('nicora:open-tutorial'));
    }
  };

  const handleOpenPageTutorialClick = () => {
    setIsProfileMenuOpen(false);
    if (onOpenPageTutorial) {
      onOpenPageTutorial();
    } else {
      window.dispatchEvent(new CustomEvent('nicora:open-page-tutorial'));
    }
  };

  return (
    <>
      <header className="fixed top-0 inset-x-0 z-40 bg-nicora-teal-dark/95 backdrop-blur-xl text-white shadow-clean border-b border-white/10 pt-safe">
        <div className="h-14 px-3.5 flex items-center justify-between gap-2">
          {/* Sinistra: Logo bianco compatto */}
          <div className="flex items-center flex-shrink-0" aria-label={title}>
            <NicoraLogo size={26} variant="white" />
          </div>

          {/* Centro: Switcher Sedi compatto unificato col desktop */}
          <div className="inline-flex items-center p-0.5 rounded-full bg-black/25 border border-white/10">
            <button
              type="button"
              onClick={() => onChangeLocation?.('gazzada')}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all min-h-[32px] cursor-pointer ${
                activeLocation === 'gazzada'
                  ? 'bg-nicora-orange text-white shadow-sm'
                  : 'text-white/70 hover:text-white'
              }`}
            >
              Gazzada
            </button>
            <button
              type="button"
              onClick={() => onChangeLocation?.('varese')}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all min-h-[32px] cursor-pointer ${
                activeLocation === 'varese'
                  ? 'bg-nicora-orange text-white shadow-sm'
                  : 'text-white/70 hover:text-white'
              }`}
            >
              Varese
            </button>
          </div>

          {/* Destra: Guida Pagina, Tasto Aggiorna & Avatar Profilo */}
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <button
              type="button"
              onClick={handleOpenPageTutorialClick}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/15 active:scale-95 text-white flex items-center justify-center transition-all border border-white/10 cursor-pointer"
              title="Guida rapida per questa pagina"
              aria-label="Guida di questa pagina"
            >
              <HelpCircle size={15} className="text-white/90" />
            </button>

            {onRefreshShifts && (
              <button
                type="button"
                onClick={handleRefresh}
                disabled={isRefreshing}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/15 active:scale-95 text-white flex items-center justify-center transition-all border border-white/10 disabled:opacity-60 cursor-pointer"
                title="Sincronizza e aggiorna i turni dal server"
                aria-label="Aggiorna turni"
              >
                <RefreshCw
                  size={14}
                  className={isRefreshing ? 'animate-spin text-nicora-orange-light' : 'text-white/90'}
                />
              </button>
            )}

            {/* Profilo Utente con dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
                className="w-9 h-9 rounded-full bg-nicora-orange text-white font-bold text-xs flex items-center justify-center shadow-sm ring-2 ring-white/15 active:scale-95 transition-transform focus:outline-none cursor-pointer"
                title="Profilo e opzioni sessione"
                aria-label="Menu profilo"
              >
                {employee?.avatar || employee?.name?.slice(0, 2).toUpperCase() || 'NG'}
              </button>

              {/* Menu Profilo Dropdown Popup */}
              {isProfileMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40 bg-black/25"
                    onClick={() => setIsProfileMenuOpen(false)}
                  />
                  <div className="absolute right-0 top-11 z-50 w-60 rounded-2xl bg-white text-nicora-text p-2 shadow-modal border border-nicora-sage-border animate-in fade-in zoom-in-95 duration-150">
                    <div className="flex items-center gap-2.5 px-2.5 py-2 pb-2.5 border-b border-neutral-100">
                      <div className="w-9 h-9 rounded-full bg-nicora-teal-dark text-white flex items-center justify-center font-serif font-bold text-sm shrink-0">
                        {employee?.avatar || employee?.name?.slice(0, 2).toUpperCase() || 'NG'}
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="text-xs font-bold text-nicora-title truncate">
                          {employee?.name || 'Collaboratore'}
                        </span>
                        <span className="text-[11px] text-nicora-muted truncate">
                          {isManagerAccount
                            ? 'Direzione / Responsabile'
                            : employee?.role
                            ? `Reparto ${employee.role}`
                            : 'Collaboratore'}
                        </span>
                        <span className="text-[10px] text-nicora-orange font-semibold uppercase mt-0.5">
                          {activeLocation === 'gazzada' ? 'Sede Gazzada' : 'Sede Varese'}
                        </span>
                      </div>
                    </div>

                    <div className="pt-1.5 flex flex-col gap-0.5">
                      <InstallPWAButton variant="full" className="w-full justify-center mb-1" />

                      <button
                        type="button"
                        onClick={handleOpenTutorialClick}
                        className="w-full flex items-center gap-2.5 py-2 px-2.5 rounded-xl text-left text-nicora-text hover:bg-nicora-sage-light text-xs font-medium transition-colors cursor-pointer"
                      >
                        <HelpCircle size={15} className="text-nicora-teal shrink-0" />
                        <span>Guida completa all&apos;app</span>
                      </button>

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
                          onLogout?.();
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

      {/* Modal Cambio PIN / Password Accessibile Ovunque */}
      {isPinModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-[#e2e8e4] w-full max-w-sm overflow-hidden">
            <div className="bg-[#002f32] text-white p-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound size={18} className="text-amber-300" />
                <h3 className="font-serif text-sm font-semibold">
                  {isOwnerAccount ? 'Modifica Password Direzione' : 'Modifica PIN Personale'}
                </h3>
              </div>
              <button onClick={() => setIsPinModalOpen(false)} className="text-white hover:opacity-80">
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSavePin} className="p-4 space-y-3 text-xs">
              {pinError && (
                <div className="bg-rose-50 border border-rose-200 text-rose-800 p-2.5 rounded-xl flex items-center gap-2 text-xs">
                  <AlertCircle size={14} className="text-rose-600 shrink-0" />
                  <span>{pinError}</span>
                </div>
              )}
              {pinSuccess && (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-2.5 rounded-xl flex items-center gap-2 text-xs">
                  <Check size={14} className="text-emerald-600 shrink-0" />
                  <span>{pinSuccess}</span>
                </div>
              )}

              <div>
                <label className="block font-semibold text-neutral-700 mb-0.5">
                  {isOwnerAccount ? 'Password Attuale:' : 'PIN Attuale:'}
                </label>
                <input
                  type="password"
                  value={currentPinInput}
                  onChange={(e) => setCurrentPinInput(e.target.value)}
                  placeholder={isOwnerAccount ? 'Password attuale' : 'PIN attuale'}
                  maxLength={isOwnerAccount ? 32 : 6}
                  className="w-full bg-neutral-50 border border-[#e2e8e4] rounded-xl px-3 py-2 text-sm font-bold"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-neutral-700 mb-0.5">
                  {isOwnerAccount ? 'Nuova Password:' : 'Nuovo PIN (min. 4 cifre):'}
                </label>
                <input
                  type="password"
                  value={newPinInput}
                  onChange={(e) => setNewPinInput(e.target.value)}
                  placeholder={isOwnerAccount ? 'Nuova password' : 'Nuovo PIN'}
                  maxLength={isOwnerAccount ? 32 : 6}
                  className="w-full bg-neutral-50 border border-[#e2e8e4] rounded-xl px-3 py-2 text-sm font-bold"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-neutral-700 mb-0.5">
                  {isOwnerAccount ? 'Conferma Nuova Password:' : 'Conferma Nuovo PIN:'}
                </label>
                <input
                  type="password"
                  value={confirmPinInput}
                  onChange={(e) => setConfirmPinInput(e.target.value)}
                  placeholder={isOwnerAccount ? 'Ripeti nuova password' : 'Ripeti nuovo PIN'}
                  maxLength={isOwnerAccount ? 32 : 6}
                  className="w-full bg-neutral-50 border border-[#e2e8e4] rounded-xl px-3 py-2 text-sm font-bold"
                  required
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsPinModalOpen(false)}
                  className="px-3 py-1.5 text-neutral-600 font-semibold"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#002f32] text-white font-bold rounded-xl shadow-sm"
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
