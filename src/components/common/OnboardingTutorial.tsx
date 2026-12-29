import React, { useState, useEffect, useRef } from 'react';
import {
  CalendarDays,
  Clock,
  LayoutGrid,
  Mail,
  Sparkles,
  UserCheck,
  X,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Contact,
  Shield,
  ArrowLeftRight,
  Cpu,
  RefreshCw,
  Send,
  HelpCircle,
  Play,
  Film,
  BookOpen,
  Monitor,
  Smartphone,
} from 'lucide-react';
import {
  formatTimestamp,
  getGuideForRole,
  getTutorialVideoUrl,
  resolveActiveChapterIndex,
  resolveChapterIndexForTab,
  resolveStartTimeForTab,
  type TutorialNavTab,
} from '../../domain/tutorialCatalog';

interface SlideConfig {
  tabName: string;
  tabIcon: React.ElementType;
  title: string;
  description: string;
  activeNavTab: TutorialNavTab | 'none';
  badgePrefix?: string;
  renderGraphic: () => React.ReactNode;
}

interface OnboardingTutorialProps {
  userRole: 'admin' | 'staff';
  userId?: string;
  forceOpen?: boolean;
  suppressAutoOpen?: boolean;
  contextTab?: TutorialNavTab | null;
  onSwitchToFullTour?: () => void;
  onClose?: () => void;
}

export const OnboardingTutorial: React.FC<OnboardingTutorialProps> = ({
  userRole,
  userId = 'default',
  forceOpen = false,
  suppressAutoOpen = false,
  contextTab = null,
  onSwitchToFullTour,
  onClose,
}) => {
  const storageKey = `nicora_tutorial_seen_${userRole}_${userId}`;

  const [isVisible, setIsVisible] = useState<boolean>(() => {
    if (forceOpen) return true;
    if (suppressAutoOpen) return false;
    if (typeof window === 'undefined') return false;
    return !localStorage.getItem(storageKey);
  });

  const [currentStep, setCurrentStep] = useState(0);
  const [viewMode, setViewMode] = useState<'video' | 'cards'>('video');
  const [chapterIndex, setChapterIndex] = useState<number>(() =>
    resolveChapterIndexForTab(userRole, contextTab)
  );
  const [pendingSeekSec, setPendingSeekSec] = useState<number | null>(() =>
    resolveStartTimeForTab(userRole, contextTab)
  );
  const [hasCompletedVideo, setHasCompletedVideo] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const guide = getGuideForRole(userRole);
  const chapters = guide.chapters;
  const safeChapterIndex = Math.min(chapterIndex, Math.max(0, chapters.length - 1));
  const activeChapter = chapters[safeChapterIndex];

  // Auto-apertura post-login (aspetta che ForcePinChangeModal si chiuda per i nuovi collaboratori)
  useEffect(() => {
    if (forceOpen) return;
    if (suppressAutoOpen) {
      setIsVisible(false);
      return;
    }
    if (typeof window === 'undefined') return;
    if (!localStorage.getItem(storageKey)) {
      setChapterIndex(0);
      setPendingSeekSec(0);
      setViewMode('video');
      setVideoError(false);
      setIsPlaying(false);
      setIsVisible(true);
    }
  }, [suppressAutoOpen, forceOpen, storageKey]);

  // Aggiorna visibilità e minutaggio iniziale quando si apre manualmente o da ? su una pagina specifica
  useEffect(() => {
    if (forceOpen) {
      const targetIdx = resolveChapterIndexForTab(userRole, contextTab);
      const targetSec = resolveStartTimeForTab(userRole, contextTab);
      setCurrentStep(0);
      setChapterIndex(targetIdx);
      setPendingSeekSec(targetSec);
      setViewMode('video');
      setVideoError(false);
      setIsPlaying(false);
      setIsVisible(true);

      const el = videoRef.current;
      if (el && el.readyState >= 1) {
        try {
          el.currentTime = targetSec;
          setPendingSeekSec(null);
        } catch {
          // wait for onLoadedMetadata
        }
      }
    }
  }, [forceOpen, contextTab, userRole]);

  // Gestione Swipe touch per mobile
  const [touchStartX, setTouchStartX] = useState<number | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchStartX(e.targetTouches[0].clientX);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX === null) return;
    const touchEndX = e.changedTouches[0].clientX;
    const diff = touchStartX - touchEndX;

    if (diff > 45) {
      // Swipe verso sinistra -> Avanti
      handleNext();
    } else if (diff < -45 && currentStep > 0) {
      // Swipe verso destra -> Indietro
      setCurrentStep((prev) => prev - 1);
    }
    setTouchStartX(null);
  };

  const handleDismiss = () => {
    try {
      localStorage.setItem(storageKey, 'true');
    } catch {
      // Fallback
    }
    setIsVisible(false);
    if (onClose) onClose();
  };

  // Rilevamento viewport desktop vs mobile per adattare grafica e spiegazioni
  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth >= 768;
  });

  useEffect(() => {
    const handleResize = () => setIsDesktop(window.innerWidth >= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Mini-barra di navigazione simulata: Desktop (barra orizzontale in alto) vs Mobile (dock dark botanical in basso)
  const renderMiniNavBar = (activeTab: TutorialNavTab | 'none') => {
    const navItems = [
      { id: 'today', label: isDesktop ? 'Oggi in Sede' : 'Oggi', icon: Clock },
      ...(userRole !== 'admin'
        ? [{ id: 'my-shifts' as const, label: isDesktop ? 'I Miei Turni' : 'Turni', icon: CalendarDays }]
        : []),
      { id: 'planner', label: 'Tabellone', icon: LayoutGrid },
      { id: 'requests', label: isDesktop ? 'Richieste & Ferie' : 'Richieste', icon: Mail },
      ...(userRole === 'admin'
        ? [{ id: 'personnel' as const, label: 'Personale', icon: Contact }]
        : []),
    ];

    if (isDesktop) {
      return (
        <div className="w-full max-w-[350px] bg-neutral-100/90 border border-nicora-sage-border rounded-xl p-1.5 flex items-center justify-between shadow-subtle mt-2.5">
          <div className="flex items-center gap-1 w-full justify-around">
            {navItems.map((item) => {
              const isActive = item.id === activeTab;
              const Icon = item.icon;
              return (
                <div
                  key={item.id}
                  className={`flex items-center gap-1 px-2 py-1 rounded-full text-[9.5px] font-bold transition-all ${
                    isActive
                      ? 'bg-nicora-teal-dark text-white shadow-sm'
                      : 'text-neutral-500 bg-white/70'
                  }`}
                >
                  <Icon size={11} className={isActive ? 'text-nicora-orange-light' : 'text-neutral-400'} />
                  <span>{item.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    return (
      <div className="w-full max-w-[310px] bg-nicora-teal-dark border border-white/15 rounded-full p-1 flex items-center justify-around shadow-sm mt-3">
        {navItems.map((item) => {
          const isActive = item.id === activeTab;
          const Icon = item.icon;
          return (
            <div
              key={item.id}
              className={`flex flex-col items-center px-2 py-1 rounded-full transition-all ${
                isActive
                  ? 'bg-nicora-orange text-white shadow-sm'
                  : 'text-white/65'
              }`}
            >
              <Icon size={13} className={isActive ? 'text-white' : 'text-white/70'} />
              <span className={`text-[8.5px] font-semibold mt-0.5 ${isActive ? 'text-white' : 'text-white/75'}`}>
                {item.label}
              </span>
            </div>
          );
        })}
      </div>
    );
  };

  // ----------------------------------------------------------------------
  // SLIDES PER COLLABORATORI (STAFF)
  // ----------------------------------------------------------------------
  const staffSlides: SlideConfig[] = [
    {
      tabName: 'I Miei Turni',
      tabIcon: CalendarDays,
      activeNavTab: 'my-shifts',
      title: 'Tutti i tuoi orari settimanali',
      description: isDesktop
        ? 'Clicca sulla scheda "I Miei Turni" nella barra di navigazione in alto per consultare il tuo orario preciso, gli stacchi pranzo e le ore pianificate della settimana.'
        : 'Tocca la scheda "I Miei Turni" in basso per consultare il tuo orario preciso, gli stacchi pranzo e le ore pianificate della settimana.',
      renderGraphic: () => (
        <div className="flex flex-col items-center w-full">
          <div className="w-full max-w-[280px] bg-white border border-emerald-200/80 rounded-2xl p-3 shadow-sm">
            <div className="flex items-center justify-between pb-2 border-b border-gray-100">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full">
                Mercoledì 15 Ottobre
              </span>
              <span className="text-[10px] font-semibold text-emerald-700 flex items-center gap-1">
                <CheckCircle2 size={11} /> Confermato
              </span>
            </div>
            <div className="pt-2 flex items-center justify-between">
              <div>
                <span className="text-base font-bold text-neutral-900 block">08:30 – 13:00</span>
                <span className="text-[11px] text-neutral-500">Reparto Serra Fredda</span>
              </div>
              <div className="w-8 h-8 rounded-xl bg-emerald-100/70 text-emerald-800 flex items-center justify-center font-bold text-xs">
                4.5h
              </div>
            </div>
          </div>
          {renderMiniNavBar('my-shifts')}
        </div>
      ),
    },
    {
      tabName: 'Oggi',
      tabIcon: Clock,
      activeNavTab: 'today',
      title: 'Chi lavora con te oggi',
      description: isDesktop
        ? 'Nella scheda "Oggi in Sede" in alto trovi in tempo reale i colleghi in servizio nel vivaio e nel tuo reparto, così saprai sempre su chi contare.'
        : 'Nella scheda "Oggi" in basso trovi in tempo reale i colleghi in servizio nel vivaio e nel tuo reparto, così saprai sempre su chi contare.',
      renderGraphic: () => (
        <div className="flex flex-col items-center w-full">
          <div className="w-full max-w-[280px] bg-white border border-gray-200/80 rounded-2xl p-3 shadow-sm space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-nicora-teal text-white flex items-center justify-center text-xs font-bold font-serif">
                  M
                </div>
                <div className="text-left">
                  <span className="text-xs font-bold text-neutral-900 block leading-tight">Marco V.</span>
                  <span className="text-[10px] text-neutral-500">Cassa • 08:30 – 12:30</span>
                </div>
              </div>
              <span className="text-[9px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                In servizio
              </span>
            </div>
            <div className="flex items-center justify-between pt-1 border-t border-gray-100">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-nicora-orange text-white flex items-center justify-center text-xs font-bold font-serif">
                  E
                </div>
                <div className="text-left">
                  <span className="text-xs font-bold text-neutral-900 block leading-tight">Elena R.</span>
                  <span className="text-[10px] text-neutral-500">Fioreria • 14:00 – 19:30</span>
                </div>
              </div>
              <span className="text-[9px] font-semibold text-neutral-500 bg-neutral-100 px-2 py-0.5 rounded-full">
                Pomeriggio
              </span>
            </div>
          </div>
          {renderMiniNavBar('today')}
        </div>
      ),
    },
    {
      tabName: 'Tabellone',
      tabIcon: LayoutGrid,
      activeNavTab: 'planner',
      title: 'La settimana completa della sede',
      description: isDesktop
        ? 'Nella scheda "Tabellone" in alto consulti i turni pubblicati di tutta la squadra giorno per giorno, così vedi i reparti coperti e individui subito con chi proporre un eventuale scambio.'
        : 'Nella scheda "Tabellone" in basso scorri i giorni della settimana pubblicata con tutti i colleghi e i reparti, utile anche per capire con chi concordare uno scambio turno.',
      renderGraphic: () => (
        <div className="flex flex-col items-center w-full">
          <div className="w-full max-w-[280px] bg-white border border-gray-200/80 rounded-2xl p-3 shadow-sm text-left space-y-2">
            <div className="flex items-center justify-between pb-1.5 border-b border-gray-100">
              <span className="text-[10px] font-bold text-nicora-teal-dark">Settimana Pubblicata</span>
              <span className="text-[9px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                Tutta la sede
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-[9.5px]">
              <div className="bg-emerald-50/80 border border-emerald-100 rounded-lg p-1.5">
                <span className="font-bold text-neutral-800 block">Sabrina</span>
                <span className="text-emerald-800">Cassa · 08:30</span>
              </div>
              <div className="bg-amber-50/80 border border-amber-100 rounded-lg p-1.5">
                <span className="font-bold text-neutral-800 block">Eleonora</span>
                <span className="text-amber-800">Fioreria · 09:00</span>
              </div>
              <div className="bg-neutral-50 border border-neutral-200/80 rounded-lg p-1.5">
                <span className="font-bold text-neutral-800 block">Marco</span>
                <span className="text-neutral-500">Riposo</span>
              </div>
            </div>
          </div>
          {renderMiniNavBar('planner')}
        </div>
      ),
    },
    {
      tabName: 'Richieste',
      tabIcon: Mail,
      activeNavTab: 'requests',
      title: 'Ferie, scambi, orari e malattia',
      description: isDesktop
        ? 'In "Richieste & Ferie" richiedi ferie o permessi (anche su più giorni), proponi scambi turno a un collega, chiedi variazioni d\'orario o segnali malattia. Gli scambi passano in Direzione solo dopo l\'ok del collega.'
        : 'In "Richieste" invii ferie (anche su più giorni), scambi turno con i colleghi, variazioni d\'orario o malattia. Gli scambi arrivano in Direzione appena il collega accetta.',
      renderGraphic: () => (
        <div className="flex flex-col items-center w-full">
          <div className="w-full max-w-[280px] bg-white border border-gray-200/80 rounded-2xl p-3 shadow-sm">
            <div className="flex items-center justify-between pb-1.5 border-b border-gray-100">
              <span className="text-xs font-bold text-neutral-800 flex items-center gap-1.5">
                <Mail size={13} className="text-nicora-orange" /> Ferie · 3 giorni
              </span>
              <span className="text-[9px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                In valutazione
              </span>
            </div>
            <div className="pt-2 text-left">
              <span className="text-[11px] text-neutral-700 block font-medium">Dal 12 al 14 Gennaio · Scambi · Orario</span>
              <span className="text-[10px] text-neutral-500 italic block mt-0.5">Aggiorna il tabellone appena la Direzione approva</span>
            </div>
          </div>
          {renderMiniNavBar('requests')}
        </div>
      ),
    },
    {
      tabName: 'Aggiorna & Aiuto',
      tabIcon: RefreshCw,
      activeNavTab: 'none',
      badgePrefix: 'Barra in alto:',
      title: 'Tasti "Aggiorna" e "?" sempre a portata',
      description: isDesktop
        ? 'In alto a destra trovi due icone utili: il punto di domanda (?) apre subito la guida della pagina in cui ti trovi; l\'icona circolare aggiorna all\'istante i turni pubblicati dal server senza rifare il login.'
        : 'In alto a destra trovi il tasto "?" per rivedere la guida della pagina corrente e l\'icona circolare per riscaricare subito i turni aggiornati dal server senza uscire dall\'app.',
      renderGraphic: () => (
        <div className="flex flex-col items-center w-full">
          <div className="w-full max-w-[280px] bg-gradient-to-r from-nicora-teal-dark to-nicora-teal text-white rounded-2xl p-3 shadow-sm">
            <div className="flex items-center justify-between pb-2 border-b border-white/20">
              <span className="text-[11px] font-serif font-bold text-white">Barra Superiore</span>
              <div className="flex items-center gap-1.5">
                <div className="w-7 h-7 rounded-full bg-white/15 flex items-center justify-center ring-2 ring-emerald-300/80">
                  <HelpCircle size={13} className="text-white" />
                </div>
                <div className="w-7 h-7 rounded-full bg-white/20 flex items-center justify-center ring-2 ring-nicora-orange animate-pulse">
                  <RefreshCw size={13} className="text-white" />
                </div>
                <div className="w-7 h-7 rounded-full bg-nicora-orange text-white text-[10px] font-bold flex items-center justify-center">
                  NC
                </div>
              </div>
            </div>
            <div className="pt-2 text-[10px] text-emerald-100 flex items-center gap-1.5">
              <Sparkles size={12} className="text-amber-300 shrink-0" />
              <span>Tocca ? per la guida di pagina o la freccia per sincronizzare</span>
            </div>
          </div>
        </div>
      ),
    },
  ];

  // ----------------------------------------------------------------------
  // SLIDES PER RESPONSABILI (ADMIN / MANAGER) - 6 SLIDE COMPLETE
  // ----------------------------------------------------------------------
  const adminSlides: SlideConfig[] = [
    {
      tabName: 'Oggi',
      tabIcon: Clock,
      activeNavTab: 'today',
      title: isDesktop ? 'Presenze e presidi in tempo reale' : 'Chi è presente oggi in sede',
      description: isDesktop
        ? 'Nella scheda "Oggi in Sede" monitori in tempo reale tutti i collaboratori in servizio nella data odierna, verificando all\'istante chi è al lavoro, chi è di riposo o in ferie e il presidio continuo della Cassa.'
        : 'Nella scheda "Oggi" monitori in tempo reale tutti i colleghi al lavoro oggi nella sede selezionata, controllando i reparti attivi e la copertura della cassa.',
      renderGraphic: () => (
        <div className="flex flex-col items-center w-full">
          <div className="w-full max-w-[280px] bg-white border border-emerald-200/80 rounded-2xl p-3 shadow-sm space-y-2 text-left">
            <div className="flex items-center justify-between pb-1.5 border-b border-gray-100">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full">
                Oggi in Sede
              </span>
              <span className="text-[10px] font-bold text-emerald-700 flex items-center gap-1">
                <CheckCircle2 size={11} /> Cassa Coperta
              </span>
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-nicora-teal text-white flex items-center justify-center text-xs font-bold font-serif">
                  S
                </div>
                <div className="text-left">
                  <span className="text-xs font-bold text-neutral-900 block leading-tight">Sabrina</span>
                  <span className="text-[10px] text-neutral-500">Cassa • 08:30 – 19:30</span>
                </div>
              </div>
              <span className="text-[9px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                In servizio
              </span>
            </div>
            <div className="flex items-center justify-between pt-1 border-t border-gray-100">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-neutral-200 text-neutral-600 flex items-center justify-center text-xs font-bold font-serif">
                  E
                </div>
                <div className="text-left">
                  <span className="text-xs font-bold text-neutral-900 block leading-tight">Eleonora</span>
                  <span className="text-[10px] text-neutral-500">Riposo</span>
                </div>
              </div>
              <span className="text-[9px] font-semibold text-neutral-500 bg-neutral-100 px-2 py-0.5 rounded-full">
                Riposo
              </span>
            </div>
          </div>
          {renderMiniNavBar('today')}
        </div>
      ),
    },
    {
      tabName: 'Tabellone',
      tabIcon: LayoutGrid,
      activeNavTab: 'planner',
      title: isDesktop ? 'Griglia turni e coperture settimanali' : 'Griglia turni e coperture da mobile',
      description: isDesktop
        ? 'Clicca sulla scheda "Tabellone" nella barra in alto per navigare le settimane, controllare la copertura oraria dei reparti e individuare subito gli orari vuoti.'
        : 'Tocca la scheda "Tabellone" in basso per scorrere i giorni della settimana, verificare la copertura dei reparti e individuare subito eventuali orari o mansioni scoperte.',
      renderGraphic: () => (
        <div className="flex flex-col items-center w-full">
          <div className="w-full max-w-[280px] bg-white border border-gray-200/80 rounded-2xl p-3 shadow-sm text-left">
            <div className="flex items-center justify-between pb-1.5 border-b border-gray-100">
              <span className="text-[11px] font-bold text-neutral-800">Settimana 42 • Sede Gazzada</span>
              <span className="text-[9px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full">
                98% Copertura
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5 pt-2 text-center text-[10px]">
              <div className="bg-emerald-50 text-emerald-800 font-semibold p-1.5 rounded-lg border border-emerald-100">
                Lun 13<br/><span className="text-[8px] font-normal">Completo</span>
              </div>
              <div className="bg-emerald-50 text-emerald-800 font-semibold p-1.5 rounded-lg border border-emerald-100">
                Mar 14<br/><span className="text-[8px] font-normal">Completo</span>
              </div>
              <div className="bg-amber-50 text-amber-800 font-semibold p-1.5 rounded-lg border border-amber-200">
                Mer 15<br/><span className="text-[8px] font-normal">-1 Cassa</span>
              </div>
              <div className="bg-emerald-50 text-emerald-800 font-semibold p-1.5 rounded-lg border border-emerald-100">
                Gio 16<br/><span className="text-[8px] font-normal">Completo</span>
              </div>
            </div>
          </div>
          {renderMiniNavBar('planner')}
        </div>
      ),
    },
    {
      tabName: 'Tabellone',
      tabIcon: Cpu,
      activeNavTab: 'planner',
      title: 'Come funziona l\'algoritmo "Genera Bozza"',
      description:
        'Il motore calcola i turni ripartendo le ore di contratto su 5 giorni a settimana, preserva 2 giorni di riposo, garantisce 11h tra turni e assegna ogni reparto in base al punteggio competenze (1-10).',
      renderGraphic: () => (
        <div className="flex flex-col items-center w-full">
          <div className="w-full max-w-[280px] bg-white border border-emerald-200 rounded-2xl p-3 shadow-sm text-left">
            <div className="flex items-center gap-2 pb-2 border-b border-emerald-100">
              <div className="w-7 h-7 rounded-lg bg-nicora-teal text-white flex items-center justify-center">
                <Cpu size={14} />
              </div>
              <div className="leading-tight">
                <span className="text-[11px] font-bold text-neutral-900 block">Algoritmo di Calcolo</span>
                <span className="text-[9px] text-emerald-700 font-semibold">Regole contrattuali & riposi</span>
              </div>
            </div>
            <div className="pt-2 space-y-1.5 text-[10px]">
              <div className="flex items-center justify-between text-neutral-700">
                <span>• Ripartizione oraria:</span>
                <span className="font-bold text-neutral-900">5 gg / settimana</span>
              </div>
              <div className="flex items-center justify-between text-neutral-700">
                <span>• Rispetto vincolo riposo:</span>
                <span className="font-bold text-emerald-700">11 ore minime</span>
              </div>
              <div className="flex items-center justify-between text-neutral-700">
                <span>• Priorità competenze:</span>
                <span className="font-bold text-nicora-teal">Punteggi 1–10</span>
              </div>
            </div>
          </div>
          {renderMiniNavBar('planner')}
        </div>
      ),
    },
    {
      tabName: 'Tabellone',
      tabIcon: Send,
      activeNavTab: 'planner',
      title: 'Bozza e Pubblicazione allo Staff',
      description: isDesktop
        ? 'Quando generi i turni del mese, rimangono in bozza privata visibile solo alla Direzione per consentirti verifiche e modifiche. Quando il piano è pronto, premi "Pubblica Turni allo Staff" per renderli ufficiali sui profili dei collaboratori.'
        : 'Quando generi i turni, restano in bozza privata per consentirti modifiche con calma. Quando sei pronto, premi "Pubblica" per renderli ufficiali per tutti i collaboratori.',
      renderGraphic: () => (
        <div className="flex flex-col items-center w-full">
          <div className="w-full max-w-[280px] bg-white border border-amber-300 rounded-2xl p-3 shadow-sm text-left">
            <div className="flex items-center justify-between pb-1.5 border-b border-amber-100">
              <span className="text-[10px] font-bold text-amber-900 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200 flex items-center gap-1">
                <Clock size={10} className="text-amber-600" /> Bozza non pubblicata
              </span>
              <span className="text-[9px] text-neutral-400 font-medium">Solo Direzione</span>
            </div>
            <p className="text-[10px] text-neutral-600 mt-1.5 leading-snug">
              I collaboratori continuano a vedere solo i turni precedenti confermati. Zero lag e nessuna notifica prematura sui loro smartphone.
            </p>
            <div className="mt-2.5 pt-2 border-t border-neutral-100 flex items-center justify-between">
              <span className="text-[10px] text-emerald-700 font-bold">Turni pronti?</span>
              <span className="bg-emerald-600 text-white text-[10px] font-bold px-2.5 py-1 rounded-lg flex items-center gap-1 shadow-subtle">
                <Send size={10} /> Pubblica allo Staff
              </span>
            </div>
          </div>
          {renderMiniNavBar('planner')}
        </div>
      ),
    },
    {
      tabName: 'Tabellone',
      tabIcon: UserCheck,
      activeNavTab: 'planner',
      title: 'Gestione imprevisti e sostituzioni',
      description:
        'In caso di malattia o assenza improvvisa, tocca il turno nel "Tabellone": il sistema ti suggerisce all\'istante i collaboratori idonei e disponibili, privilegiando chi è a riposo senza creare vuoti altrove.',
      renderGraphic: () => (
        <div className="flex flex-col items-center w-full">
          <div className="w-full max-w-[280px] bg-white border border-rose-200 rounded-2xl p-3 shadow-sm text-left">
            <div className="flex items-center justify-between pb-1.5 border-b border-gray-100">
              <span className="text-[10px] font-bold text-rose-700 flex items-center gap-1">
                <AlertTriangle size={12} /> Assenza improvvisa
              </span>
              <span className="text-[9px] text-neutral-500 font-medium">Oggi 14:00</span>
            </div>
            <div className="mt-2 p-2 bg-emerald-50/70 border border-emerald-200/80 rounded-xl flex items-center justify-between">
              <div>
                <span className="text-[9px] uppercase font-bold text-emerald-800 block">Sostituto suggerito:</span>
                <span className="text-xs font-bold text-neutral-900">Chiara B. (Serra Fredda)</span>
              </div>
              <span className="text-[10px] font-semibold text-emerald-700 bg-white px-2 py-1 rounded-lg border border-emerald-200 shadow-subtle">
                Assegna
              </span>
            </div>
          </div>
          {renderMiniNavBar('planner')}
        </div>
      ),
    },
    {
      tabName: 'Personale',
      tabIcon: Contact,
      activeNavTab: 'personnel',
      title: 'Scheda Personale & Competenze',
      description: isDesktop
        ? 'Dalla scheda "Personale & Competenze" in alto gestisci l\'organico, modifichi al volo le ore di contratto (40h, 30h, 24h, 20h) e tari i punteggi 1-10 per reparto usati dall\'algoritmo per bilanciare i turni.'
        : 'Tocca la scheda "Personale" per gestire l\'organico, modificare al volo le ore di contratto (40h, 30h, 24h, 20h) e tarare i punteggi da 1 a 10 per reparto usati dall\'algoritmo per bilanciare i turni.',
      renderGraphic: () => (
        <div className="flex flex-col items-center w-full">
          <div className="w-full max-w-[280px] bg-white border border-gray-200 rounded-2xl p-3 shadow-sm text-left">
            <div className="flex items-center justify-between pb-1.5 border-b border-gray-100">
              <span className="text-xs font-bold text-neutral-900">Stefania (Cassa)</span>
              <span className="text-[9px] font-bold text-nicora-teal bg-emerald-50 px-2 py-0.5 rounded-full">
                40h / sett
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 pt-2 text-center text-[10px]">
              <div className="bg-emerald-50 text-emerald-800 font-bold p-1 rounded-lg">
                Cassa 10
              </div>
              <div className="bg-amber-50 text-amber-800 font-bold p-1 rounded-lg">
                Fioreria 6
              </div>
              <div className="bg-neutral-50 text-neutral-700 font-bold p-1 rounded-lg">
                Decor 7
              </div>
            </div>
          </div>
          {renderMiniNavBar('personnel')}
        </div>
      ),
    },
    {
      tabName: 'Richieste',
      tabIcon: ArrowLeftRight,
      activeNavTab: 'requests',
      title: 'Richieste e scambi turno tra colleghi',
      description: isDesktop
        ? 'Nella scheda "Richieste & Ferie" in alto approvi ferie e permessi. Per gli scambi turno, i colleghi si accordano prima tra loro; una volta concordato, la richiesta arriva alla Direzione per la convalida finale.'
        : 'Nella scheda "Richieste" approvi ferie e permessi. Per gli scambi turno, i due collaboratori si accordano prima tra loro; una volta concordato, la richiesta arriva alla Direzione per la convalida finale.',
      renderGraphic: () => (
        <div className="flex flex-col items-center w-full">
          <div className="w-full max-w-[280px] bg-white border border-gray-200 rounded-2xl p-2.5 shadow-sm text-left">
            <div className="flex items-center justify-between pb-1 border-b border-gray-100">
              <span className="text-[11px] font-bold text-neutral-800 flex items-center gap-1">
                <ArrowLeftRight size={12} className="text-nicora-orange" /> Scambio Turno
              </span>
              <span className="text-[8.5px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-full">
                Concordato tra colleghi
              </span>
            </div>
            <p className="text-[10px] text-neutral-600 mt-1.5">
              <strong>Sabrina ⇄ Eleonora:</strong> scambio turno Mercoledì 15 con Giovedì 16. In attesa del tuo tocco per approvare.
            </p>
          </div>
          {renderMiniNavBar('requests')}
        </div>
      ),
    },
    {
      tabName: 'Esclusive Admin',
      tabIcon: Shield,
      activeNavTab: 'none',
      badgePrefix: 'Area Direzione:',
      title: 'Tutte le funzioni riservate alla Direzione',
      description:
        'Solo tu come responsabile vedi: il pulsante "Genera Bozza", la cancellazione e override manuale dei turni, l\'export PDF stampabile A4, la matrice competenze e la tab "Personale".',
      renderGraphic: () => (
        <div className="flex flex-col items-center w-full">
          <div className="w-full max-w-[280px] bg-gradient-to-br from-nicora-teal-dark to-nicora-teal text-white rounded-2xl p-3 shadow-sm text-left">
            <div className="flex items-center gap-1.5 pb-1.5 border-b border-white/20">
              <Shield size={14} className="text-amber-300" />
              <span className="text-[11px] font-bold">Privilegi Esclusivi Responsabile</span>
            </div>
            <div className="pt-2 grid grid-cols-2 gap-1.5 text-[9.5px]">
              <span className="bg-white/10 px-2 py-1 rounded-lg">Genera & Pubblica</span>
              <span className="bg-white/10 px-2 py-1 rounded-lg">Stampa A4 / PDF</span>
              <span className="bg-white/10 px-2 py-1 rounded-lg">Gestione Organico</span>
              <span className="bg-white/10 px-2 py-1 rounded-lg">Override Turni</span>
            </div>
          </div>
          {renderMiniNavBar('planner')}
        </div>
      ),
    },
  ];

  const allSlides = userRole === 'admin' ? adminSlides : staffSlides;
  const contextualSlides = contextTab
    ? allSlides.filter((s) => s.activeNavTab === contextTab)
    : allSlides;
  const slides = contextualSlides.length > 0 ? contextualSlides : allSlides;
  const isContextualMode = Boolean(contextTab && contextualSlides.length > 0);
  const safeStep = Math.min(currentStep, slides.length - 1);

  const handleNext = () => {
    if (safeStep < slides.length - 1) {
      setCurrentStep(safeStep + 1);
    } else {
      handleDismiss();
    }
  };

  if (!isVisible) return null;

  const activeSlide = slides[safeStep];
  const TabIcon = activeSlide.tabIcon;
  const badgePrefix = activeSlide.badgePrefix ?? (isDesktop ? 'Scheda in alto:' : 'Scheda in basso:');
  const videoUrl = getTutorialVideoUrl(userRole, isDesktop);

  const seekAndOptionallyPlay = (targetSec: number, autoPlay: boolean) => {
    setVideoError(false);
    const el = videoRef.current;
    if (!el) {
      setPendingSeekSec(targetSec);
      return;
    }
    try {
      if (el.readyState >= 1) {
        el.currentTime = targetSec;
        setPendingSeekSec(null);
      } else {
        setPendingSeekSec(targetSec);
      }
    } catch {
      setPendingSeekSec(targetSec);
    }
    if (autoPlay) {
      el.muted = false;
      el.play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }
  };

  const handlePlayVideo = () => {
    const startAt = pendingSeekSec ?? (activeChapter?.startSec ?? 0);
    const el = videoRef.current;
    if (!el) return;
    if (pendingSeekSec !== null && el.readyState >= 1) {
      try {
        el.currentTime = startAt;
        setPendingSeekSec(null);
      } catch {
        // ignore
      }
    }
    el.muted = false;
    el.play()
      .then(() => setIsPlaying(true))
      .catch(() => setIsPlaying(false));
  };

  const handleJumpToChapter = (idx: number) => {
    const target = chapters[idx];
    if (!target) return;
    setChapterIndex(idx);
    seekAndOptionallyPlay(target.startSec, true);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4 animate-tutorial-backdrop"
      onTouchStart={viewMode === 'cards' ? handleTouchStart : undefined}
      onTouchEnd={viewMode === 'cards' ? handleTouchEnd : undefined}
    >
      {/* Sfondo cliccabile per uscire velocemente */}
      <div className="fixed inset-0 -z-10" onClick={handleDismiss} />

      {/* Sheet Container: Bottom Sheet su smartphone, card centrata su desktop */}
      <div
        className={`w-full ${
          viewMode === 'video' && isDesktop ? 'max-w-3xl' : 'max-w-md'
        } bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-nicora-sage-border overflow-hidden flex flex-col max-h-[94vh] pb-safe ${
          isDesktop ? 'animate-tutorial-desktop' : 'animate-tutorial-mobile'
        }`}
      >
        {/* Banner superiore esplicito */}
        <div className="bg-gradient-to-r from-nicora-teal-dark via-nicora-teal to-nicora-teal-dark text-white px-5 py-2.5 flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
            <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-emerald-100 truncate">
              {viewMode === 'video'
                ? userRole === 'admin'
                  ? 'Video Guida • Direzione'
                  : 'Video Guida • Collaboratori'
                : isContextualMode
                ? `Guida Pagina • ${activeSlide.tabName}`
                : "Benvenuto • Guida Rapida all'App"}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-white/80 bg-white/10 px-2 py-0.5 rounded-full">
              {isDesktop ? <Monitor size={11} /> : <Smartphone size={11} />}
              <span>{isDesktop ? 'Desktop' : 'Mobile'}</span>
            </span>
            <button
              type="button"
              onClick={handleDismiss}
              className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors cursor-pointer"
              aria-label="Chiudi guida"
            >
              <X size={14} />
            </button>
          </div>
        </div>

        {/* Selettore Modalità: Video Guida vs Schede Rapide */}
        <div className="flex flex-col gap-2 px-4 sm:px-5 pt-3 pb-2.5 border-b border-neutral-100 bg-neutral-50/70">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex p-0.5 bg-neutral-200/70 rounded-xl">
              <button
                type="button"
                onClick={() => setViewMode('video')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                  viewMode === 'video'
                    ? 'bg-nicora-teal-dark text-white shadow-sm'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                <Film size={12} />
                <span>Video Guida</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  videoRef.current?.pause();
                  setViewMode('cards');
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                  viewMode === 'cards'
                    ? 'bg-nicora-teal-dark text-white shadow-sm'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                <BookOpen size={12} />
                <span>Schede Rapide</span>
              </button>
            </div>

            {viewMode === 'video' && (
              <span className="text-[10px] font-bold text-nicora-teal bg-nicora-teal-light border border-nicora-teal-border/40 px-2.5 py-1 rounded-full whitespace-nowrap shrink-0">
                Durata {guide.durationHint}
              </span>
            )}
          </div>

          {viewMode === 'video' && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {chapters.map((ch, idx) => {
                const isActive = idx === safeChapterIndex;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => handleJumpToChapter(idx)}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition-all cursor-pointer border ${
                      isActive
                        ? 'bg-nicora-orange text-white border-nicora-orange shadow-sm'
                        : 'bg-white text-neutral-600 border-neutral-200 hover:border-neutral-300'
                    }`}
                  >
                    <span className={`text-[10px] font-semibold ${isActive ? 'text-white/90' : 'text-neutral-400'}`}>
                      {formatTimestamp(ch.startSec)}
                    </span>
                    <span>{ch.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {viewMode === 'video' && activeChapter ? (
          <>
            <div className="px-4 sm:px-5 pt-3 pb-3 space-y-2.5 overflow-y-auto">
              <div className="flex items-start justify-between gap-3">
                <div className="text-left min-w-0">
                  <h2 className="text-base sm:text-lg font-bold text-neutral-900 leading-snug">
                    {activeChapter.title}
                  </h2>
                  <p className="text-xs text-neutral-600 leading-relaxed mt-0.5">
                    {activeChapter.description}
                  </p>
                </div>
                {safeChapterIndex > 0 && (
                  <button
                    type="button"
                    onClick={() => handleJumpToChapter(0)}
                    className="text-[11px] font-bold text-nicora-teal hover:underline whitespace-nowrap shrink-0 mt-0.5 cursor-pointer"
                  >
                    Dall&apos;inizio
                  </button>
                )}
              </div>

              {/* Player Video Unico Adattivo (Desktop 16:9 / Mobile 9:16) con salto al minutaggio esatto */}
              <div
                className={`relative mx-auto overflow-hidden rounded-2xl bg-nicora-teal-dark border border-nicora-teal-border/30 shadow-md ${
                  isDesktop
                    ? 'w-full aspect-video max-h-[54vh]'
                    : 'w-full max-w-[260px] aspect-[9/16] max-h-[50vh]'
                }`}
              >
                <video
                  ref={videoRef}
                  key={videoUrl}
                  src={videoUrl}
                  controls
                  playsInline
                  preload="metadata"
                  onLoadedMetadata={(e) => {
                    if (pendingSeekSec !== null && pendingSeekSec > 0) {
                      try {
                        e.currentTarget.currentTime = pendingSeekSec;
                      } catch {
                        // ignore
                      }
                    }
                    setPendingSeekSec(null);
                  }}
                  onTimeUpdate={(e) => {
                    const liveIdx = resolveActiveChapterIndex(userRole, e.currentTarget.currentTime);
                    if (liveIdx !== chapterIndex) {
                      setChapterIndex(liveIdx);
                    }
                  }}
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  onEnded={() => {
                    setIsPlaying(false);
                    setHasCompletedVideo(true);
                  }}
                  onError={() => {
                    setVideoError(true);
                    setIsPlaying(false);
                  }}
                  className="w-full h-full object-contain bg-nicora-teal-dark"
                />

                {!isPlaying && !videoError && (
                  <button
                    type="button"
                    onClick={handlePlayVideo}
                    aria-label="Riproduci video tutorial"
                    className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/30 hover:bg-black/40 transition-colors cursor-pointer"
                  >
                    <span className="w-14 h-14 rounded-full bg-nicora-orange text-white flex items-center justify-center shadow-lg transition-transform hover:scale-105 active:scale-95">
                      <Play size={24} className="ml-0.5" fill="currentColor" />
                    </span>
                    <span className="text-xs font-bold text-white bg-black/55 px-3 py-1 rounded-full">
                      {safeChapterIndex > 0
                        ? `Avvia da ${activeChapter.shortLabel} (${formatTimestamp(activeChapter.startSec)})`
                        : 'Avvia video con audio'}
                    </span>
                  </button>
                )}

                {videoError && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-nicora-teal-dark text-white p-4 text-center">
                    <Film size={24} className="text-nicora-orange-light" />
                    <p className="text-xs font-semibold">
                      Video non disponibile offline in questo momento.
                    </p>
                    <button
                      type="button"
                      onClick={() => setViewMode('cards')}
                      className="text-xs font-bold bg-nicora-orange hover:bg-nicora-orange-hover text-white px-3.5 py-2 rounded-xl cursor-pointer"
                    >
                      Apri Schede Rapide
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Footer Video */}
            <div className="px-5 py-3.5 bg-neutral-50/90 border-t border-neutral-100 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleDismiss}
                className="text-xs font-semibold text-neutral-500 hover:text-neutral-800 px-2.5 py-1.5 rounded-lg hover:bg-neutral-100 cursor-pointer"
              >
                {hasCompletedVideo ? 'Chiudi' : 'Salta per ora'}
              </button>

              <button
                type="button"
                onClick={handleDismiss}
                className="flex items-center gap-1.5 px-4 py-2.5 bg-nicora-teal hover:bg-nicora-teal-hover active:scale-95 text-white text-xs font-bold rounded-xl shadow-sm transition-transform cursor-pointer"
              >
                <span>Inizia a usare l&apos;app</span>
                <CheckCircle2 size={14} />
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Intestazione Scheda Rapida con Badge Scheda */}
            <div className="flex items-center justify-between px-5 pt-3 pb-2 border-b border-neutral-100 bg-neutral-50/50">
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-nicora-teal-light text-nicora-teal-dark border border-nicora-teal-border/40">
                <TabIcon size={13} className="text-nicora-teal" />
                <span className="text-[11px] font-bold tracking-wide">
                  {badgePrefix} &quot;{activeSlide.tabName}&quot;
                </span>
              </div>
              <span className="text-[10px] font-semibold text-neutral-500">
                {slides.length > 1 ? `Passo ${safeStep + 1} di ${slides.length}` : 'Scheda pagina'}
              </span>
            </div>

            {/* Area Contenuto Slide */}
            <div
              key={`${contextTab || 'full'}-${safeStep}`}
              className="px-5 pt-5 pb-3 text-center flex flex-col items-center justify-center overflow-y-auto animate-slide-swap"
            >
              <div className="w-full flex justify-center py-2 mb-3 bg-neutral-50/70 border border-neutral-100 rounded-2xl">
                {activeSlide.renderGraphic()}
              </div>

              <h2 className="text-lg sm:text-xl font-bold text-neutral-900 mb-1.5 leading-snug">
                {activeSlide.title}
              </h2>

              <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed max-w-xs mx-auto">
                {activeSlide.description}
              </p>
            </div>

            {/* Barra di navigazione inferiore Schede */}
            <div className="px-5 py-4 bg-neutral-50/90 border-t border-neutral-100 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {slides.length > 1 && (
                  <div className="flex gap-1.5 items-center">
                    {slides.map((_, index) => (
                      <span
                        key={index}
                        className={`h-2 rounded-full transition-all duration-300 ${
                          index === safeStep
                            ? 'w-6 bg-nicora-teal'
                            : 'w-2 bg-neutral-300'
                        }`}
                      />
                    ))}
                  </div>
                )}

                {isContextualMode && onSwitchToFullTour && (
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentStep(0);
                      onSwitchToFullTour();
                    }}
                    className="text-[11px] font-semibold text-nicora-teal hover:text-nicora-teal-dark underline underline-offset-2 cursor-pointer"
                  >
                    Vedi tutta la guida
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                {safeStep > 0 && (
                  <button
                    type="button"
                    onClick={() => setCurrentStep(safeStep - 1)}
                    className="px-3 py-2 text-xs font-bold text-neutral-600 hover:text-neutral-900 rounded-xl transition-colors cursor-pointer"
                  >
                    Indietro
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleNext}
                  className="flex items-center gap-1.5 px-4 py-2.5 bg-nicora-teal hover:bg-nicora-teal-hover active:scale-95 text-white text-xs font-bold rounded-xl shadow-sm transition-transform cursor-pointer"
                >
                  <span>
                    {safeStep === slides.length - 1
                      ? isContextualMode
                        ? 'Ho capito'
                        : 'Inizia'
                      : 'Avanti'}
                  </span>
                  {safeStep === slides.length - 1 ? (
                    <CheckCircle2 size={14} />
                  ) : (
                    <ArrowRight size={14} />
                  )}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
