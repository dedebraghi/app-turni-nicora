# AGENTS.md — App Turni Nicora (Nicora Garden Shift Scheduling PWA)

## Panoramica Progetto
PWA per la gestione e pianificazione dei turni di lavoro del personale di **Nicora Garden** (multisede, viste manager e dipendente, richieste ferie/permessi/scambi turno, sostituzioni di emergenza e export CSV/stampa).

- **Stack Frontend**: React 19, TypeScript, Vite, Tailwind CSS, Lucide React, `vite-plugin-pwa`.
- **Backend / Database**: Supabase (`@supabase/supabase-js`) con PostgreSQL (`locations`, `employees`, `shifts`, `shift_requests`) e Realtime WebSocket (`nicora_realtime_unified`).
- **Autenticazione**: PIN client-side (`pin`, `is_manager`, flag owner/admin).
- **Test & Quality**: Vitest (`npm test`), Oxlint (`npm run lint`), safety CLI database (`scripts/safety/db-safety.mjs`).
- **Deploy**: Vercel (`app-turni-nicora`).
- **Documentazione tecnica dettagliata**: `PROJECT.md`.

## Regole Operative
- **Aggiornamento obbligatorio**: dopo ogni modifica rilevante (codice, fix, test, deploy), aggiornare subito la sezione `Stato Corrente & Passaggio di Consegne` qui sotto.
- **Privacy Staff & Bozze**: i dipendenti vedono solo i mesi pubblicati (`sys-app-config.skills.published_months`), mai le bozze non pubblicate.
- **Sicurezza DB**: usare `scripts/safety/db-safety.mjs` prima di operazioni distruttive o test sul database.

## Stato Corrente & Passaggio di Consegne (Ultimo Aggiornamento: 22/12/2026)
- **Completato:**
  - Milestones M0–M4 documentate in `PROJECT.md` e keep-alive Supabase (`49df342`).
  - **Security Hardening v2 & Bugfix Parity (22/12/2026)**: rimossa backdoor `NicoraMaster2026!` da client e SQL; hashing bcrypt (`pgcrypto`) dei PIN/password; chiusa lettura pubblica anonima (`USING (true)`) su `employees`/`shifts`/`shift_requests` tramite RPC autenticate (`authenticate_employee`, `get_login_directory`, `get_authenticated_*`, `create_shift_request_secure`, `logout_session`); chiuso bypass autorizzazione collega in `update_shift_request_secure`; risolto Stored XSS nelle stampe (`escapeHtml` + rimozione script inline e `'unsafe-inline'` da CSP in `vercel.json`) e CSV formula injection; risolto bug sync cloud competenze/ore in `App.tsx`; allineata validazione PIN a 4 cifre; cablato `onRefreshShifts` su tutti gli header mobile; corretto indirizzo ufficiale Varese (`Via Carnia 133`).
  - **Fase 2 — Restyling Apple-First Dark Botanical & Allineamento PC↔Mobile (22/12/2026)**: creato token botanico unico `src/domain/departmentTheme.ts` (pillole botaniche soft, zero viola/fucsia/indigo, un solo arancione `#ea580c`); unificati status bar PWA (`#002f32`), header mobile a 1 riga scura (`MobileHeader.tsx`, 56px + `pt-safe`), menu profilo sobrio stile iOS su Mobile/Desktop (`MobileHeader.tsx`/`AppHeader.tsx`) e floating bottom dock iPhone-first (`ResponsiveNav.tsx`, `h-16` dark glass con pillola attiva `#ea580c`); sostituite tutte le 249 classi Tailwind v4 invalide in v3.4 (`h-15`, `shadow-xs`, `shadow-2xs`, `backdrop-blur-xs`, `py-0.2`), pesi faux-bold (`font-black`/`font-extrabold`) ed emoji UI (sostituite con icone Lucide); aggiunta Hero *Riepilogo Direzione* su *Oggi* per il Titolare (`TodayPresenceMobile`/`Desktop`); introdotto empty state pulito su *Tabellone* per mesi con 0 turni e guardie anti-falso allarme criticità su settimane senza turni generati (`MobileDayView`/`PlannerGrid`); ripulite card *Personale* con tasto `Modifica` + menu compatto `···` stile iOS; resa dinamica la schermata Login (stagione e festivi reali). Validato con 197/197 test verdi, `oxlint` 0 errori e build Vite+PWA.
  - **UX Collaboratori, Richieste Multi-Giorno, Guida Contestuale & Fix Persistenza (22/12/2026)**: risolto falso logout al cambio PIN (strip hash bcrypt in `mapDbToEmployee` + filtro hash in `App.tsx` + re-auth token anche su cambio PIN da menu profilo); unificata etichetta `Tabellone` su Desktop e Mobile (`ResponsiveNav.tsx`); aggiunta slide `Tabellone` nel tutorial staff e tasto `?` contestuale per pagina su `AppHeader.tsx` e `MobileHeader.tsx` con filtro per ruolo/pagina in `OnboardingTutorial.tsx`; aggiunto intervallo `Dal → Al` con conteggio compatto (*1 giorno / N giorni*) su *Ferie & Permessi* e *Malattia* (`LeaveRequestsDesktop`/`Mobile`, `PendingRequestsBanner`), etichette corrette per ogni tab, stepper visivo 1→2→3 su *Scambio Turno* e indirizzo Varese `Via Carnia 133`; chiusi 3 bug di collegamento Richieste↔Bozza/Supabase (salvataggio `endDate` su `target_shift_date`, `[META_ORARIO]` per variazione orario e `[META_PUC]` per malattia in `supabaseClient.ts`; lettura `sick` + range multi-giorno e protezione override scambi approvati in `schedulerEngine.ts`; upsert delta turni su approvazione in `App.tsx`). Validato con 202/202 test verdi (`tests/unit/requests-multiday-and-pin.test.ts`), `oxlint` 0 errori e build Vite+PWA.
  - Differenziale ore nel `WORKLOG_NICORA.md`: 40,5h concordate (810 €) + 3,0h extra (hardening v1/v2 + restyling Fase 2) incluse gratuitamente nei 6 mesi di assistenza.
- **In Sospeso / Bug Noti:**
  - Nessun blocco tecnico aperto (modifiche del 22/12/2026 committate e pushate su `main` per deploy Vercel).
- **Prossimo Passo Immediato:** Verifica visiva su smartphone/desktop di `https://app-turni-nicora.vercel.app/` dopo il deploy Vercel in vista della demo live di gennaio con Vittore Nicora.
