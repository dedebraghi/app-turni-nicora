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
  - Differenziale ore nel `WORKLOG_NICORA.md`: 40,5h concordate (810 €) + 2,0h extra di hardening incluse gratuitamente nei 6 mesi di assistenza.
- **In Sospeso / Bug Noti:**
  - Eseguire `supabase/migration_security_hardening.sql` nel SQL Editor di Supabase per attivare lato DB le RPC v2, bcrypt e il blocco RLS GDPR (il frontend è già retrocompatibile fino all'esecuzione).
  - Fase 2 Design & Allineamento UI (Apple-first per iPhone 390–430px + safe-area iOS, e media Android): floating bottom dock, unificazione header PC/Mobile, fix classi Tailwind v3.4 (`h-15`, `shadow-xs`, `py-0.2`), rimozione colori fuori palette (viola/fucsia/indigo) ed emoji UI, empty-state Dicembre/Vittore.
  - Aggiornare Node.js locale sul PC di Davide da `v24.16.0` a `>= 24.22.1` per la falla Node2Shell (CVE-2026-111497).
- **Prossimo Passo Immediato:** Eseguire `supabase/migration_security_hardening.sql` su Supabase, poi procedere con la Fase 2 (restyling Apple-first + floating bottom bar + allineamento PC↔Mobile).
