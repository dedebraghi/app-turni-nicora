export type TutorialNavTab = 'today' | 'my-shifts' | 'planner' | 'requests' | 'personnel';
export type TutorialRole = 'admin' | 'staff';

export interface TutorialChapter {
  id: 'staff-1' | 'staff-2' | 'admin-1' | 'admin-2';
  role: TutorialRole;
  shortLabel: string;
  title: string;
  description: string;
  durationHint: string;
  tabs: TutorialNavTab[];
}

export const TUTORIAL_CHAPTERS: TutorialChapter[] = [
  {
    id: 'staff-1',
    role: 'staff',
    shortLabel: 'Accesso e Turni',
    title: 'Accesso, Oggi, Turni e Tabellone',
    description:
      'Come accedere con il PIN, controllare chi è in servizio oggi, consultare i tuoi turni settimanali, leggere il Tabellone e usare guida (?) e aggiorna.',
    durationHint: '~1 min',
    tabs: ['today', 'my-shifts', 'planner'],
  },
  {
    id: 'staff-2',
    role: 'staff',
    shortLabel: 'Richieste e Scambi',
    title: 'Ferie, Malattia e Scambio Turno',
    description:
      'Come richiedere ferie o permessi anche su più giorni, segnalare malattia e proporre uno scambio turno con entrambi gli esiti spiegati passo per passo.',
    durationHint: '~1 min',
    tabs: ['requests'],
  },
  {
    id: 'admin-1',
    role: 'admin',
    shortLabel: 'Bozza e Pubblica',
    title: 'Sedi, Genera Bozza e Pubblicazione',
    description:
      'Cambio sede Gazzada/Varese dalla barra superiore, generazione automatica del mese, controllo bozza privata e pubblicazione allo staff.',
    durationHint: '~1 min',
    tabs: ['today', 'planner'],
  },
  {
    id: 'admin-2',
    role: 'admin',
    shortLabel: 'Richieste e Report',
    title: 'Richieste, Sostituzioni, Personale e Report',
    description:
      'Avviso richieste sul Tabellone, approvazione o rifiuto con nota in Richieste & Ferie, sostituzione rapida reparti scoperti, competenze, Reset PIN e Report Ore.',
    durationHint: '~1 min',
    tabs: ['requests', 'personnel'],
  },
];

export function getChaptersForRole(role: TutorialRole): TutorialChapter[] {
  return TUTORIAL_CHAPTERS.filter((ch) => ch.role === role);
}

export function resolveChapterIndexForTab(
  role: TutorialRole,
  contextTab?: TutorialNavTab | null
): number {
  if (!contextTab) return 0;
  const chapters = getChaptersForRole(role);
  const idx = chapters.findIndex((ch) => ch.tabs.includes(contextTab));
  return idx >= 0 ? idx : 0;
}

export function getTutorialVideoUrl(
  chapterId: TutorialChapter['id'],
  isDesktop: boolean
): string {
  return `/tutorials/${chapterId}-${isDesktop ? 'desktop' : 'mobile'}.mp4`;
}
