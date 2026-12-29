export type TutorialNavTab = 'today' | 'my-shifts' | 'planner' | 'requests' | 'personnel';
export type TutorialRole = 'admin' | 'staff';

export interface TutorialChapterMarker {
  id: string;
  shortLabel: string;
  title: string;
  description: string;
  startSec: number;
  tabs: TutorialNavTab[];
}

export interface TutorialVideoGuide {
  role: TutorialRole;
  title: string;
  description: string;
  durationHint: string;
  totalDurationSec: number;
  chapters: TutorialChapterMarker[];
}

export const TUTORIAL_GUIDES: Record<TutorialRole, TutorialVideoGuide> = {
  staff: {
    role: 'staff',
    title: 'Guida Completa Collaboratori',
    description:
      'Accesso con PIN, chi è di turno oggi, i tuoi turni settimanali, Tabellone, richieste ferie/malattia e scambio turno.',
    durationHint: '2:23',
    totalDurationSec: 143.3,
    chapters: [
      {
        id: 'intro',
        shortLabel: 'Intro',
        title: 'Benvenuto in Nicora Turni',
        description: "Panoramica introduttiva dell'app Turni Nicora Garden per i collaboratori.",
        startSec: 0,
        tabs: [],
      },
      {
        id: 'login',
        shortLabel: 'Accesso e PIN',
        title: 'Accesso, cambio PIN e recupero',
        description: 'Come scegliere sede e nome, cambiare il PIN iniziale 1-2-3-4 e richiedere il reset.',
        startSec: 7.1,
        tabs: [],
      },
      {
        id: 'today',
        shortLabel: 'Oggi',
        title: 'Oggi in Sede',
        description: 'Verifica subito se lavori oggi, in che reparto sei e quali colleghi sono di turno con te.',
        startSec: 33.7,
        tabs: ['today'],
      },
      {
        id: 'my-shifts',
        shortLabel: 'I Miei Turni',
        title: 'I Miei Turni settimanali',
        description: 'Scorri le settimane da domenica a sabato con orari, riposi e monte ore totale.',
        startSec: 42.5,
        tabs: ['my-shifts'],
      },
      {
        id: 'planner',
        shortLabel: 'Tabellone',
        title: 'Tabellone, guida (?) e aggiorna',
        description: 'Consulta la settimana completa della sede e usa i tasti ? e ricarica in alto.',
        startSec: 55.4,
        tabs: ['planner'],
      },
      {
        id: 'requests',
        shortLabel: 'Richieste e Scambi',
        title: 'Ferie, Malattia e Scambio Turno',
        description:
          'Richieste anche su più giorni, codice INPS malattia e scambio turno con entrambi gli esiti.',
        startSec: 82.6,
        tabs: ['requests'],
      },
    ],
  },
  admin: {
    role: 'admin',
    title: 'Guida Completa Direzione',
    description:
      'Cambio sede, generazione bozza e pubblicazione, gestione richieste, sostituzioni rapide, competenze, Reset PIN e Report Ore.',
    durationHint: '2:16',
    totalDurationSec: 135.7,
    chapters: [
      {
        id: 'intro',
        shortLabel: 'Intro',
        title: 'Benvenuto · Pannello Direzione',
        description: "Panoramica introduttiva dell'app Turni Nicora Garden per la Direzione.",
        startSec: 0,
        tabs: [],
      },
      {
        id: 'planner',
        shortLabel: 'Sedi, Bozza e Pubblica',
        title: 'Sedi, Genera Bozza e Pubblicazione',
        description:
          'Cambio sede Gazzada/Varese dalla barra in alto, generazione bozza privata, ritocchi manuali e pubblicazione allo staff.',
        startSec: 6.6,
        tabs: ['today', 'planner'],
      },
      {
        id: 'requests',
        shortLabel: 'Richieste e Sostituzioni',
        title: 'Richieste, Rifiuto con nota e Sostituzioni',
        description:
          'Avviso richieste sul Tabellone, gestione in Richieste & Ferie, copertura reparti scoperti e sostituzione da turno singolo.',
        startSec: 67.6,
        tabs: ['requests'],
      },
      {
        id: 'personnel',
        shortLabel: 'Personale e Report',
        title: 'Personale, Reset PIN e Report Ore',
        description:
          'Ore di contratto, competenze 1–10 riservate, Reset PIN dal menu azioni e Report Mensile Ore in Excel/stampa.',
        startSec: 115.8,
        tabs: ['personnel'],
      },
    ],
  },
};

export function getGuideForRole(role: TutorialRole): TutorialVideoGuide {
  return TUTORIAL_GUIDES[role];
}

export function getTutorialVideoUrl(role: TutorialRole, isDesktop: boolean): string {
  return `/tutorials/${role}-${isDesktop ? 'desktop' : 'mobile'}.mp4`;
}

export function resolveChapterIndexForTab(
  role: TutorialRole,
  contextTab?: TutorialNavTab | null
): number {
  if (!contextTab) return 0;
  const { chapters } = TUTORIAL_GUIDES[role];
  const idx = chapters.findIndex((ch) => ch.tabs.includes(contextTab));
  return idx >= 0 ? idx : 0;
}

export function resolveStartTimeForTab(
  role: TutorialRole,
  contextTab?: TutorialNavTab | null
): number {
  const idx = resolveChapterIndexForTab(role, contextTab);
  return TUTORIAL_GUIDES[role].chapters[idx]?.startSec ?? 0;
}

export function resolveActiveChapterIndex(role: TutorialRole, currentTimeSec: number): number {
  const { chapters } = TUTORIAL_GUIDES[role];
  let active = 0;
  for (let i = 0; i < chapters.length; i++) {
    if (currentTimeSec + 0.15 >= chapters[i].startSec) {
      active = i;
    }
  }
  return active;
}

export function formatTimestamp(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}
