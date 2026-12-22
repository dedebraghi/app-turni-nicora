-- ================================================================
-- NICORA GARDEN - MIGRATION v2: SECURITY HARDENING, BCRYPT PIN HASHING,
-- SERVER-SIDE SESSIONS (MANAGER + STAFF) & GDPR RLS ISOLATION
-- Data: 22 Dicembre 2026
-- Idempotente: eseguibile più volte in sicurezza nel SQL Editor Supabase.
--
-- Obiettivi:
-- 1. Eliminare completamente la master password hardcoded dal codice e dal DB.
-- 2. Hashare con pgcrypto/bcrypt tutti i PIN e le password personalizzate.
-- 3. Revocare SELECT USING (true) su employees, shifts e shift_requests per anon:
--    nessun leak pre-login di PII, bozze turni non pubblicate o dati sanitari/INPS.
-- 4. Introdurre employee_sessions + RPC autenticate per lettura/creazione/aggiornamento
--    richieste (chiudendo il bypass di autenticazione in update_shift_request_secure).
-- 5. Aggiungere logout_session per revoca immediata dei token lato server.
-- ================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- ----------------------------------------------------------------
-- 1. COLONNA SICURA 'has_custom_pin', BCRYPT HASHING E PROTEZIONE 'pin'
-- ----------------------------------------------------------------
ALTER TABLE employees ADD COLUMN IF NOT EXISTS has_custom_pin BOOLEAN NOT NULL DEFAULT FALSE;

CREATE OR REPLACE FUNCTION is_default_pin_value(p_val TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
    RETURN p_val IS NULL
        OR TRIM(p_val) = ''
        OR TRIM(p_val) IN ('123', '1234', 'admin');
END;
$$;

CREATE OR REPLACE FUNCTION verify_pin_secret(p_stored TEXT, p_input TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
    IF p_stored IS NULL OR p_input IS NULL THEN
        RETURN FALSE;
    END IF;
    IF p_stored LIKE '$2a$%' OR p_stored LIKE '$2b$%' OR p_stored LIKE '$2y$%' THEN
        RETURN extensions.crypt(p_input, p_stored) = p_stored;
    END IF;
    RETURN p_stored = p_input;
END;
$$;

-- Migrazione one-shot idempotente: converte eventuali PIN/password personalizzati
-- già presenti in chiaro in hash bcrypt (salta i default '1234'/'123'/'admin')
UPDATE employees
SET pin = extensions.crypt(TRIM(pin), extensions.gen_salt('bf', 10)),
    has_custom_pin = TRUE
WHERE NOT is_default_pin_value(pin)
  AND pin NOT LIKE '$2a$%'
  AND pin NOT LIKE '$2b$%'
  AND pin NOT LIKE '$2y$%';

-- Sincronizza il flag has_custom_pin per tutti i record
UPDATE employees
SET has_custom_pin = NOT is_default_pin_value(pin);

-- Trigger automatico: mantiene allineato 'has_custom_pin'
CREATE OR REPLACE FUNCTION sync_employee_has_custom_pin()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    NEW.has_custom_pin := NOT is_default_pin_value(NEW.pin);
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_employee_has_custom_pin ON employees;
CREATE TRIGGER trg_sync_employee_has_custom_pin
BEFORE INSERT OR UPDATE OF pin ON employees
FOR EACH ROW
EXECUTE FUNCTION sync_employee_has_custom_pin();

-- Revoca la lettura della colonna 'pin' ai ruoli pubblici (Anti-Leak)
REVOKE SELECT (pin) ON employees FROM anon, authenticated;

-- ----------------------------------------------------------------
-- 2. TABELLE DI SICUREZZA INTERNE (Rate Limiting & Sessioni)
-- ----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS auth_rate_limits (
    target_key TEXT PRIMARY KEY,
    failed_attempts INTEGER NOT NULL DEFAULT 0,
    locked_until TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE auth_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON auth_rate_limits FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS manager_sessions (
    token TEXT PRIMARY KEY,
    manager_email TEXT NOT NULL,
    employee_id TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days')
);

ALTER TABLE manager_sessions ADD COLUMN IF NOT EXISTS employee_id TEXT;
ALTER TABLE manager_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON manager_sessions FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS employee_sessions (
    token TEXT PRIMARY KEY,
    employee_id TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days')
);

ALTER TABLE employee_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON employee_sessions FROM anon, authenticated;

-- ----------------------------------------------------------------
-- 3. RIMOZIONE POLICY RLS PERMISSIVE (GDPR Art. 9 & Isolamento Bozze)
-- ----------------------------------------------------------------
-- Locations resta leggibile (solo anagrafica pubblica delle 2 sedi)
DROP POLICY IF EXISTS "Lettura sedi consentita a tutti" ON locations;
CREATE POLICY "Lettura sedi consentita a tutti"
ON locations FOR SELECT USING (true);

-- Employees: rimuovi ogni lettura/scrittura diretta da anon (accesso solo via RPC autenticate)
DROP POLICY IF EXISTS "Lettura collaboratori attivi consentita a tutti" ON employees;
DROP POLICY IF EXISTS "Gestione collaboratori per manager" ON employees;
DROP POLICY IF EXISTS "Modifica collaboratori consentita" ON employees;
DROP POLICY IF EXISTS "Inserimento collaboratori consentito" ON employees;
DROP POLICY IF EXISTS "Eliminazione collaboratori consentita" ON employees;

-- Shifts: rimuovi lettura/scrittura diretta da anon (impedisce lettura bozze non pubblicate)
DROP POLICY IF EXISTS "Lettura turni consentita a tutti" ON shifts;
DROP POLICY IF EXISTS "Modifica e salvataggio turni" ON shifts;
DROP POLICY IF EXISTS "Inserimento turni consentito" ON shifts;
DROP POLICY IF EXISTS "Modifica turni consentita" ON shifts;
DROP POLICY IF EXISTS "Eliminazione turni consentita" ON shifts;

-- Shift Requests: rimuovi lettura e inserimento diretti da anon (protegge malattie/INPS e anti-spoofing)
DROP POLICY IF EXISTS "Lettura richieste consentita a tutti" ON shift_requests;
DROP POLICY IF EXISTS "Inserimento richieste da collaboratori" ON shift_requests;
DROP POLICY IF EXISTS "Inserimento richieste in attesa da collaboratori" ON shift_requests;
DROP POLICY IF EXISTS "Aggiornamento e approvazione richieste" ON shift_requests;
DROP POLICY IF EXISTS "Eliminazione richieste" ON shift_requests;
DROP POLICY IF EXISTS "Aggiornamento richieste consentito" ON shift_requests;
DROP POLICY IF EXISTS "Eliminazione richieste consentita" ON shift_requests;

-- ----------------------------------------------------------------
-- 4. HELPER DI VALIDAZIONE RATE LIMIT E SESSIONI
-- ----------------------------------------------------------------
CREATE OR REPLACE FUNCTION check_and_record_rate_limit(
    p_key TEXT,
    p_is_success BOOLEAN
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_attempts INTEGER;
    v_locked TIMESTAMPTZ;
BEGIN
    SELECT failed_attempts, locked_until INTO v_attempts, v_locked
    FROM auth_rate_limits
    WHERE target_key = p_key;

    IF v_locked IS NOT NULL AND v_locked > NOW() THEN
        RETURN FALSE;
    END IF;

    IF p_is_success THEN
        DELETE FROM auth_rate_limits WHERE target_key = p_key;
        RETURN TRUE;
    ELSE
        v_attempts := COALESCE(v_attempts, 0) + 1;
        IF v_attempts >= 5 THEN
            v_locked := NOW() + INTERVAL '60 seconds';
            v_attempts := 0;
        ELSE
            v_locked := NULL;
        END IF;

        INSERT INTO auth_rate_limits (target_key, failed_attempts, locked_until, updated_at)
        VALUES (p_key, v_attempts, v_locked, NOW())
        ON CONFLICT (target_key) DO UPDATE
        SET failed_attempts = EXCLUDED.failed_attempts,
            locked_until = EXCLUDED.locked_until,
            updated_at = NOW();

        RETURN TRUE;
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION is_valid_manager_session(p_token TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF p_token IS NULL OR LENGTH(TRIM(p_token)) < 16 THEN
        RETURN FALSE;
    END IF;

    DELETE FROM manager_sessions WHERE expires_at < NOW();

    RETURN EXISTS (
        SELECT 1 FROM manager_sessions
        WHERE token = TRIM(p_token)
          AND expires_at > NOW()
    );
END;
$$;

CREATE OR REPLACE FUNCTION get_employee_id_from_session(p_token TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_emp_id TEXT;
BEGIN
    IF p_token IS NULL OR LENGTH(TRIM(p_token)) < 16 THEN
        RETURN NULL;
    END IF;

    DELETE FROM employee_sessions WHERE expires_at < NOW();

    SELECT es.employee_id INTO v_emp_id
    FROM employee_sessions es
    JOIN employees e ON e.id = es.employee_id
    WHERE es.token = TRIM(p_token)
      AND es.expires_at > NOW()
      AND e.is_active = TRUE
    LIMIT 1;

    RETURN v_emp_id;
END;
$$;

CREATE OR REPLACE FUNCTION logout_session(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF p_token IS NOT NULL AND LENGTH(TRIM(p_token)) >= 16 THEN
        DELETE FROM manager_sessions WHERE token = TRIM(p_token);
        DELETE FROM employee_sessions WHERE token = TRIM(p_token);
    END IF;
    RETURN jsonb_build_object('success', true);
END;
$$;

-- ----------------------------------------------------------------
-- 5. AUTENTICAZIONE COLLABORATORI & CAMBIO PIN (Con Bcrypt e Rate Limit)
-- ----------------------------------------------------------------
CREATE OR REPLACE FUNCTION verify_employee_pin(
    p_employee_id TEXT,
    p_pin TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_stored_pin TEXT;
    v_is_active BOOLEAN;
    v_rate_key TEXT := 'emp:' || COALESCE(TRIM(p_employee_id), 'unknown');
    v_locked TIMESTAMPTZ;
    v_is_valid BOOLEAN := FALSE;
BEGIN
    SELECT locked_until INTO v_locked
    FROM auth_rate_limits
    WHERE target_key = v_rate_key;

    IF v_locked IS NOT NULL AND v_locked > NOW() THEN
        RETURN FALSE;
    END IF;

    SELECT pin, is_active INTO v_stored_pin, v_is_active
    FROM employees
    WHERE id = p_employee_id;

    IF NOT FOUND OR v_is_active IS FALSE THEN
        PERFORM check_and_record_rate_limit(v_rate_key, FALSE);
        RETURN FALSE;
    END IF;

    IF is_default_pin_value(v_stored_pin) THEN
        v_is_valid := (TRIM(COALESCE(p_pin, '')) = '1234');
    ELSE
        v_is_valid := verify_pin_secret(v_stored_pin, p_pin);
    END IF;

    PERFORM check_and_record_rate_limit(v_rate_key, v_is_valid);
    RETURN v_is_valid;
END;
$$;

CREATE OR REPLACE FUNCTION authenticate_employee(
    p_employee_id TEXT,
    p_pin TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_is_valid BOOLEAN;
    v_is_manager BOOLEAN;
    v_email TEXT;
    v_emp_token TEXT;
    v_mgr_token TEXT := NULL;
    v_rate_key TEXT := 'emp:' || COALESCE(TRIM(p_employee_id), 'unknown');
    v_locked TIMESTAMPTZ;
BEGIN
    SELECT locked_until INTO v_locked
    FROM auth_rate_limits
    WHERE target_key = v_rate_key;

    IF v_locked IS NOT NULL AND v_locked > NOW() THEN
        RETURN jsonb_build_object(
            'success', false,
            'locked', true,
            'error', 'Troppi tentativi falliti. Riprova tra 60 secondi.'
        );
    END IF;

    v_is_valid := verify_employee_pin(p_employee_id, p_pin);
    IF NOT v_is_valid THEN
        RETURN jsonb_build_object('success', false, 'error', 'PIN non corretto');
    END IF;

    SELECT is_manager, email INTO v_is_manager, v_email
    FROM employees
    WHERE id = p_employee_id AND is_active = TRUE;

    v_emp_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
    INSERT INTO employee_sessions (token, employee_id, created_at, expires_at)
    VALUES (v_emp_token, p_employee_id, NOW(), NOW() + INTERVAL '30 days');

    IF v_is_manager IS TRUE THEN
        v_mgr_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
        INSERT INTO manager_sessions (token, manager_email, employee_id, created_at, expires_at)
        VALUES (v_mgr_token, LOWER(COALESCE(v_email, p_employee_id)), p_employee_id, NOW(), NOW() + INTERVAL '30 days');
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'employeeToken', v_emp_token,
        'managerToken', v_mgr_token
    );
END;
$$;

CREATE OR REPLACE FUNCTION change_employee_pin(
    p_employee_id TEXT,
    p_old_pin TEXT,
    p_new_pin TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_is_old_valid BOOLEAN;
    v_clean_new TEXT := TRIM(COALESCE(p_new_pin, ''));
BEGIN
    SELECT verify_employee_pin(p_employee_id, p_old_pin) INTO v_is_old_valid;

    IF NOT v_is_old_valid THEN
        RETURN jsonb_build_object('success', false, 'error', 'Il PIN attuale non è corretto o troppi tentativi effettuati');
    END IF;

    IF LENGTH(v_clean_new) < 4 THEN
        RETURN jsonb_build_object('success', false, 'error', 'Il nuovo PIN deve contenere almeno 4 cifre');
    END IF;

    IF v_clean_new IN ('1234', '1111', '0000', '123', 'admin') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Scegli un PIN personale diverso dai codici predefiniti');
    END IF;

    UPDATE employees
    SET pin = extensions.crypt(v_clean_new, extensions.gen_salt('bf', 10)),
        has_custom_pin = TRUE,
        updated_at = NOW()
    WHERE id = p_employee_id;

    -- Invalida eventuali vecchie sessioni dell'utente su altri dispositivi
    DELETE FROM employee_sessions WHERE employee_id = p_employee_id;

    RETURN jsonb_build_object('success', true);
END;
$$;

-- ----------------------------------------------------------------
-- 6. AUTENTICAZIONE DIREZIONE (Nessuna Backdoor Hardcoded)
-- ----------------------------------------------------------------
CREATE OR REPLACE FUNCTION authenticate_manager(
    p_email TEXT,
    p_password TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_emp_id TEXT;
    v_stored_pin TEXT;
    v_is_manager BOOLEAN;
    v_rate_key TEXT := 'mgr:' || LOWER(COALESCE(TRIM(p_email), 'unknown'));
    v_locked TIMESTAMPTZ;
    v_is_valid BOOLEAN := FALSE;
    v_token TEXT;
    v_emp_token TEXT;
BEGIN
    SELECT locked_until INTO v_locked
    FROM auth_rate_limits
    WHERE target_key = v_rate_key;

    IF v_locked IS NOT NULL AND v_locked > NOW() THEN
        RETURN jsonb_build_object(
            'success', false,
            'locked', true,
            'error', 'Troppi tentativi falliti. Riprova tra 60 secondi.'
        );
    END IF;

    SELECT id, pin, is_manager INTO v_emp_id, v_stored_pin, v_is_manager
    FROM employees
    WHERE (
        LOWER(email) = LOWER(TRIM(p_email))
        OR (LOWER(TRIM(p_email)) = 'vittore@nicora.eu' AND LOWER(email) = 'vittore@nicoragarden.it')
        OR (LOWER(TRIM(p_email)) = 'vittore@nicoragarden.it' AND LOWER(email) = 'vittore@nicora.eu')
    )
      AND is_active = TRUE
    LIMIT 1;

    IF NOT FOUND OR v_is_manager IS NOT TRUE THEN
        PERFORM check_and_record_rate_limit(v_rate_key, FALSE);
        RETURN jsonb_build_object('success', false, 'error', 'Credenziali Direzione non valide');
    END IF;

    -- Verifica password: solo default iniziale (finché non personalizzata) oppure hash/segreto salvato.
    -- Nessuna master password hardcoded.
    IF is_default_pin_value(v_stored_pin) THEN
        IF p_password = 'admin' OR p_password = '1234' THEN
            v_is_valid := TRUE;
        END IF;
    ELSE
        v_is_valid := verify_pin_secret(v_stored_pin, p_password);
    END IF;

    PERFORM check_and_record_rate_limit(v_rate_key, v_is_valid);

    IF NOT v_is_valid THEN
        RETURN jsonb_build_object('success', false, 'error', 'Password Direzione non corretta');
    END IF;

    v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
    v_emp_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');

    INSERT INTO manager_sessions (token, manager_email, employee_id, created_at, expires_at)
    VALUES (v_token, LOWER(TRIM(p_email)), v_emp_id, NOW(), NOW() + INTERVAL '30 days');

    INSERT INTO employee_sessions (token, employee_id, created_at, expires_at)
    VALUES (v_emp_token, v_emp_id, NOW(), NOW() + INTERVAL '30 days');

    RETURN jsonb_build_object(
        'success', true,
        'token', v_token,
        'employeeToken', v_emp_token
    );
END;
$$;

CREATE OR REPLACE FUNCTION verify_manager_password(
    p_email TEXT,
    p_password TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_res JSONB;
BEGIN
    v_res := authenticate_manager(p_email, p_password);
    RETURN COALESCE((v_res->>'success')::BOOLEAN, FALSE);
END;
$$;

-- ----------------------------------------------------------------
-- 7. LETTURE AUTENTICATE (Zero Leak Pre-Login, Bozze e GDPR Art. 9)
-- ----------------------------------------------------------------

-- 7.1 Elenco minimo pubblico per la sola tendina di login (nessuna PII sensibile)
CREATE OR REPLACE FUNCTION get_login_directory()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    RETURN COALESCE(
        (
            SELECT jsonb_agg(
                jsonb_build_object(
                    'id', e.id,
                    'name', e.name,
                    'location_id', e.location_id,
                    'role', e.role,
                    'avatar', e.avatar,
                    'is_manager', e.is_manager,
                    'is_active', e.is_active,
                    'has_custom_pin', e.has_custom_pin
                )
                ORDER BY e.name
            )
            FROM employees e
            WHERE e.is_active = TRUE
              AND e.id NOT LIKE 'sys-%'
        ),
        '[]'::jsonb
    );
END;
$$;

-- 7.2 Elenco collaboratori autenticato (completo per Direzione, minimizzato per Staff)
CREATE OR REPLACE FUNCTION get_authenticated_employees(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_emp_id TEXT;
BEGIN
    IF is_valid_manager_session(p_token) THEN
        RETURN COALESCE(
            (
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'id', e.id,
                        'name', e.name,
                        'location_id', e.location_id,
                        'role', e.role,
                        'skills', e.skills,
                        'avatar', e.avatar,
                        'email', e.email,
                        'phone', e.phone,
                        'is_manager', e.is_manager,
                        'contract_hours', e.contract_hours,
                        'is_active', e.is_active,
                        'has_custom_pin', e.has_custom_pin
                    )
                    ORDER BY e.name
                )
                FROM employees e
                WHERE e.id NOT LIKE 'sys-%'
            ),
            '[]'::jsonb
        );
    END IF;

    v_emp_id := get_employee_id_from_session(p_token);
    IF v_emp_id IS NOT NULL THEN
        RETURN COALESCE(
            (
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'id', e.id,
                        'name', e.name,
                        'location_id', e.location_id,
                        'role', e.role,
                        'skills', CASE WHEN e.id = v_emp_id THEN e.skills ELSE '{}'::jsonb END,
                        'avatar', e.avatar,
                        'email', CASE WHEN e.id = v_emp_id OR e.is_manager = TRUE THEN e.email ELSE NULL END,
                        'phone', CASE WHEN e.id = v_emp_id THEN e.phone ELSE NULL END,
                        'is_manager', e.is_manager,
                        'contract_hours', CASE WHEN e.id = v_emp_id THEN e.contract_hours ELSE 40 END,
                        'is_active', e.is_active,
                        'has_custom_pin', e.has_custom_pin
                    )
                    ORDER BY e.name
                )
                FROM employees e
                WHERE e.is_active = TRUE
                  AND e.id NOT LIKE 'sys-%'
            ),
            '[]'::jsonb
        );
    END IF;

    RETURN '[]'::jsonb;
END;
$$;

-- 7.3 Lettura turni autenticata (Manager: tutti incluse bozze; Staff: solo mesi pubblicati)
CREATE OR REPLACE FUNCTION get_authenticated_shifts(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_emp_id TEXT;
    v_pub_months JSONB;
BEGIN
    IF is_valid_manager_session(p_token) THEN
        RETURN COALESCE(
            (
                SELECT jsonb_agg(to_jsonb(s) ORDER BY s.date ASC)
                FROM shifts s
            ),
            '[]'::jsonb
        );
    END IF;

    v_emp_id := get_employee_id_from_session(p_token);
    IF v_emp_id IS NOT NULL THEN
        SELECT COALESCE(skills->'published_months', '[]'::jsonb) INTO v_pub_months
        FROM employees
        WHERE id = 'sys-app-config'
        LIMIT 1;

        RETURN COALESCE(
            (
                SELECT jsonb_agg(to_jsonb(s) ORDER BY s.date ASC)
                FROM shifts s
                WHERE (s.location_id || '_' || to_char(s.date, 'YYYY-MM')) IN (
                    SELECT jsonb_array_elements_text(COALESCE(v_pub_months, '[]'::jsonb))
                )
            ),
            '[]'::jsonb
        );
    END IF;

    RETURN '[]'::jsonb;
END;
$$;

-- 7.4 Lettura richieste autenticata (Manager: tutte; Staff: solo proprie o scambi in cui è coinvolto)
CREATE OR REPLACE FUNCTION get_authenticated_requests(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_emp_id TEXT;
BEGIN
    IF is_valid_manager_session(p_token) THEN
        RETURN COALESCE(
            (
                SELECT jsonb_agg(to_jsonb(r) ORDER BY r.created_at DESC)
                FROM shift_requests r
                WHERE r.id NOT IN ('req-1', 'req-2', 'req-3', 'req-4')
            ),
            '[]'::jsonb
        );
    END IF;

    v_emp_id := get_employee_id_from_session(p_token);
    IF v_emp_id IS NOT NULL THEN
        RETURN COALESCE(
            (
                SELECT jsonb_agg(to_jsonb(r) ORDER BY r.created_at DESC)
                FROM shift_requests r
                WHERE (r.requester_id = v_emp_id OR r.target_employee_id = v_emp_id)
                  AND r.id NOT IN ('req-1', 'req-2', 'req-3', 'req-4')
            ),
            '[]'::jsonb
        );
    END IF;

    RETURN '[]'::jsonb;
END;
$$;

-- 7.5 Lettura configurazione app (published_months & ignored_gaps) autenticata
CREATE OR REPLACE FUNCTION get_app_config_secure(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_skills JSONB;
BEGIN
    IF NOT is_valid_manager_session(p_token) AND get_employee_id_from_session(p_token) IS NULL THEN
        RETURN '{}'::jsonb;
    END IF;

    SELECT skills INTO v_skills
    FROM employees
    WHERE id = 'sys-app-config'
    LIMIT 1;

    RETURN COALESCE(v_skills, '{}'::jsonb);
END;
$$;

-- ----------------------------------------------------------------
-- 8. OPERAZIONI PROTETTE DA TOKEN SESSIONE (RPC Server-Side)
-- ----------------------------------------------------------------

-- 8.1 Salva / Aggiorna Collaboratore (SENZA sovrascrivere il PIN esistente)
CREATE OR REPLACE FUNCTION manager_save_employee(
    p_token TEXT,
    p_employee JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_id TEXT := p_employee->>'id';
BEGIN
    IF NOT is_valid_manager_session(p_token) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Sessione Direzione non valida o scaduta. Effettua nuovamente il login.');
    END IF;

    INSERT INTO employees (
        id, name, location_id, role, skills, avatar, email, phone, pin, is_manager, contract_hours, is_active, updated_at
    ) VALUES (
        v_id,
        p_employee->>'name',
        p_employee->>'location_id',
        p_employee->>'role',
        COALESCE(p_employee->'skills', '{}'::jsonb),
        p_employee->>'avatar',
        p_employee->>'email',
        p_employee->>'phone',
        '1234',
        COALESCE((p_employee->>'is_manager')::boolean, false),
        COALESCE((p_employee->>'contract_hours')::integer, 40),
        COALESCE((p_employee->>'is_active')::boolean, true),
        NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        location_id = EXCLUDED.location_id,
        role = EXCLUDED.role,
        skills = EXCLUDED.skills,
        avatar = EXCLUDED.avatar,
        email = EXCLUDED.email,
        phone = EXCLUDED.phone,
        is_manager = EXCLUDED.is_manager,
        contract_hours = EXCLUDED.contract_hours,
        is_active = EXCLUDED.is_active,
        updated_at = NOW();

    RETURN jsonb_build_object('success', true);
END;
$$;

-- 8.2 Reset PIN a '1234' da parte della Direzione (revoca anche sessioni attive)
CREATE OR REPLACE FUNCTION manager_reset_employee_pin(
    p_token TEXT,
    p_employee_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NOT is_valid_manager_session(p_token) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Sessione Direzione non autorizzata.');
    END IF;

    UPDATE employees
    SET pin = '1234',
        has_custom_pin = FALSE,
        updated_at = NOW()
    WHERE id = p_employee_id;

    DELETE FROM auth_rate_limits WHERE target_key = 'emp:' || p_employee_id;
    DELETE FROM employee_sessions WHERE employee_id = p_employee_id;
    DELETE FROM manager_sessions WHERE employee_id = p_employee_id;

    RETURN jsonb_build_object('success', true);
END;
$$;

-- 8.3 Cambio Password Direzione (Salva hash bcrypt, senza backdoor)
CREATE OR REPLACE FUNCTION manager_change_password(
    p_token TEXT,
    p_old_password TEXT,
    p_new_password TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_email TEXT;
    v_auth JSONB;
    v_clean_new TEXT := TRIM(COALESCE(p_new_password, ''));
BEGIN
    IF NOT is_valid_manager_session(p_token) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Sessione Direzione non valida.');
    END IF;

    SELECT manager_email INTO v_email FROM manager_sessions WHERE token = TRIM(p_token);

    v_auth := authenticate_manager(v_email, p_old_password);
    IF COALESCE((v_auth->>'success')::boolean, false) IS NOT TRUE THEN
        RETURN jsonb_build_object('success', false, 'error', 'La password attuale non è corretta.');
    END IF;

    IF LENGTH(v_clean_new) < 4 THEN
        RETURN jsonb_build_object('success', false, 'error', 'La nuova password deve contenere almeno 4 caratteri.');
    END IF;

    IF v_clean_new IN ('admin', '1234', '1111', '0000') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Scegli una password diversa dai valori predefiniti.');
    END IF;

    UPDATE employees
    SET pin = extensions.crypt(v_clean_new, extensions.gen_salt('bf', 10)),
        has_custom_pin = TRUE,
        updated_at = NOW()
    WHERE (
        LOWER(email) = LOWER(v_email)
        OR (LOWER(v_email) = 'vittore@nicora.eu' AND LOWER(email) = 'vittore@nicoragarden.it')
        OR (LOWER(v_email) = 'vittore@nicoragarden.it' AND LOWER(email) = 'vittore@nicora.eu')
    )
      AND is_manager = TRUE;

    -- Revoca le altre sessioni del manager tranne quella corrente
    DELETE FROM manager_sessions
    WHERE LOWER(manager_email) = LOWER(v_email)
      AND token <> TRIM(p_token);

    RETURN jsonb_build_object('success', true);
END;
$$;

-- 8.4 Archiviazione Collaboratore
CREATE OR REPLACE FUNCTION manager_archive_employee(
    p_token TEXT,
    p_employee_id TEXT,
    p_is_active BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NOT is_valid_manager_session(p_token) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Sessione Direzione non valida.');
    END IF;

    UPDATE employees
    SET is_active = p_is_active,
        updated_at = NOW()
    WHERE id = p_employee_id;

    IF p_is_active IS FALSE THEN
        DELETE FROM employee_sessions WHERE employee_id = p_employee_id;
        DELETE FROM manager_sessions WHERE employee_id = p_employee_id;
    END IF;

    RETURN jsonb_build_object('success', true);
END;
$$;

-- 8.5 Eliminazione Definitiva Collaboratore
CREATE OR REPLACE FUNCTION manager_delete_employee(
    p_token TEXT,
    p_employee_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NOT is_valid_manager_session(p_token) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Sessione Direzione non valida.');
    END IF;

    DELETE FROM employee_sessions WHERE employee_id = p_employee_id;
    DELETE FROM manager_sessions WHERE employee_id = p_employee_id;
    DELETE FROM shifts WHERE employee_id = p_employee_id;
    DELETE FROM shift_requests WHERE requester_id = p_employee_id OR target_employee_id = p_employee_id;
    DELETE FROM employees WHERE id = p_employee_id;

    RETURN jsonb_build_object('success', true);
END;
$$;

-- 8.6 Salvataggio / Upsert Turni in Batch
CREATE OR REPLACE FUNCTION manager_upsert_shifts(
    p_token TEXT,
    p_shifts JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_item JSONB;
BEGIN
    IF NOT is_valid_manager_session(p_token) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Sessione Direzione non valida.');
    END IF;

    FOR v_item IN SELECT * FROM jsonb_array_elements(p_shifts)
    LOOP
        INSERT INTO shifts (
            id, employee_id, location_id, date, type, department, start_time, end_time, area_note, is_manual_override, updated_at
        ) VALUES (
            v_item->>'id',
            v_item->>'employee_id',
            v_item->>'location_id',
            (v_item->>'date')::date,
            v_item->>'type',
            v_item->>'department',
            v_item->>'start_time',
            v_item->>'end_time',
            v_item->>'area_note',
            COALESCE((v_item->>'is_manual_override')::boolean, false),
            NOW()
        )
        ON CONFLICT (employee_id, date) DO UPDATE SET
            location_id = EXCLUDED.location_id,
            type = EXCLUDED.type,
            department = EXCLUDED.department,
            start_time = EXCLUDED.start_time,
            end_time = EXCLUDED.end_time,
            area_note = EXCLUDED.area_note,
            is_manual_override = EXCLUDED.is_manual_override,
            updated_at = NOW();
    END LOOP;

    RETURN jsonb_build_object('success', true);
END;
$$;

-- 8.7 Cancellazione Turni
CREATE OR REPLACE FUNCTION manager_delete_shifts(
    p_token TEXT,
    p_location_id TEXT DEFAULT NULL,
    p_start_date TEXT DEFAULT NULL,
    p_end_date TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NOT is_valid_manager_session(p_token) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Sessione Direzione non valida.');
    END IF;

    DELETE FROM shifts
    WHERE (p_location_id IS NULL OR location_id = p_location_id)
      AND (p_start_date IS NULL OR date >= p_start_date::date)
      AND (p_end_date IS NULL OR date <= p_end_date::date);

    RETURN jsonb_build_object('success', true);
END;
$$;

-- 8.8 Aggiornamento Configurazione Sistema (Pubblicazione Mesi & Ignored Gaps)
CREATE OR REPLACE FUNCTION manager_update_app_config(
    p_token TEXT,
    p_skills JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NOT is_valid_manager_session(p_token) THEN
        RETURN jsonb_build_object('success', false, 'error', 'Sessione Direzione non valida.');
    END IF;

    INSERT INTO employees (
        id, name, location_id, role, avatar, email, pin, is_manager, is_active, skills, updated_at
    ) VALUES (
        'sys-app-config',
        'Configurazione Sistema',
        'gazzada',
        'Area Tecnica',
        'CF',
        'system-config@nicoragarden.local',
        '1234',
        false,
        false,
        p_skills,
        NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
        skills = EXCLUDED.skills,
        updated_at = NOW();

    RETURN jsonb_build_object('success', true);
END;
$$;

-- 8.9 Inserimento Richiesta Autenticato (Impedisce spoofing / richieste anonime)
CREATE OR REPLACE FUNCTION create_shift_request_secure(
    p_token TEXT,
    p_request JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_manager BOOLEAN := is_valid_manager_session(p_token);
    v_emp_id TEXT := get_employee_id_from_session(p_token);
    v_requester_id TEXT := p_request->>'requester_id';
BEGIN
    IF NOT v_is_manager THEN
        IF v_emp_id IS NULL OR v_emp_id <> v_requester_id THEN
            RETURN jsonb_build_object('success', false, 'error', 'Sessione non autorizzata per inviare richieste.');
        END IF;
    END IF;

    INSERT INTO shift_requests (
        id, requester_id, location_id, type, target_employee_id, shift_date, target_shift_date, reason, status, manager_note
    ) VALUES (
        p_request->>'id',
        v_requester_id,
        p_request->>'location_id',
        CASE WHEN (p_request->>'type') = 'swap' THEN 'swap' ELSE 'leave' END,
        NULLIF(p_request->>'target_employee_id', ''),
        (p_request->>'shift_date')::date,
        CASE WHEN NULLIF(p_request->>'target_shift_date', '') IS NOT NULL THEN (p_request->>'target_shift_date')::date ELSE NULL END,
        COALESCE(p_request->>'reason', ''),
        'pending', -- Stato iniziale sempre forzato server-side
        p_request->>'manager_note'
    )
    ON CONFLICT (id) DO NOTHING;

    RETURN jsonb_build_object('success', true);
END;
$$;

-- 8.10 Aggiornamento Stato Richieste (Autenticazione obbligatoria sia per Direzione che per Collega)
DROP FUNCTION IF EXISTS update_shift_request_secure(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT);
CREATE OR REPLACE FUNCTION update_shift_request_secure(
    p_request_id TEXT,
    p_status TEXT,
    p_manager_note TEXT,
    p_token TEXT DEFAULT NULL,
    p_employee_id TEXT DEFAULT NULL,
    p_employee_pin TEXT DEFAULT NULL,
    p_employee_token TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_target_emp TEXT;
    v_req_emp TEXT;
    v_req_type TEXT;
    v_session_emp TEXT;
    v_authorized_colleague BOOLEAN := FALSE;
BEGIN
    -- Caso 1: Azione della Direzione con token sessione valido
    IF is_valid_manager_session(p_token) THEN
        UPDATE shift_requests
        SET status = p_status,
            manager_note = p_manager_note
        WHERE id = p_request_id;
        RETURN jsonb_build_object('success', true);
    END IF;

    -- Caso 2: Azione del collaboratore bersaglio di uno scambio turno
    SELECT requester_id, target_employee_id, type INTO v_req_emp, v_target_emp, v_req_type
    FROM shift_requests
    WHERE id = p_request_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'Richiesta non trovata.');
    END IF;

    IF v_req_type <> 'swap' OR v_target_emp IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Solo la Direzione può gestire questa richiesta.');
    END IF;

    -- Per l'approvazione finale ('approved') è obbligatorio essere Direzione
    IF p_status NOT IN ('pending', 'rejected') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Solo la Direzione può approvare definitivamente una richiesta.');
    END IF;

    -- Verifica rigorosa identità del collega destinatario tramite token sessione (o PIN)
    v_session_emp := get_employee_id_from_session(COALESCE(p_employee_token, p_token));
    IF v_session_emp IS NOT NULL AND v_session_emp = v_target_emp THEN
        v_authorized_colleague := TRUE;
    ELSIF p_employee_id IS NOT NULL
      AND p_employee_pin IS NOT NULL
      AND p_employee_id = v_target_emp
      AND verify_employee_pin(p_employee_id, p_employee_pin) THEN
        v_authorized_colleague := TRUE;
    END IF;

    IF NOT v_authorized_colleague THEN
        RETURN jsonb_build_object('success', false, 'error', 'Operazione non autorizzata: identità collega non verificata.');
    END IF;

    UPDATE shift_requests
    SET status = p_status,
        manager_note = p_manager_note
    WHERE id = p_request_id;

    RETURN jsonb_build_object('success', true);
END;
$$;

-- ----------------------------------------------------------------
-- 9. PERMESSI DI ESECUZIONE AI RUOLI CLIENT
-- ----------------------------------------------------------------
GRANT EXECUTE ON FUNCTION verify_employee_pin(TEXT, TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION authenticate_employee(TEXT, TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION change_employee_pin(TEXT, TEXT, TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION authenticate_manager(TEXT, TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION verify_manager_password(TEXT, TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION is_valid_manager_session(TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION logout_session(TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION get_login_directory() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION get_authenticated_employees(TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION get_authenticated_shifts(TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION get_authenticated_requests(TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION get_app_config_secure(TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION manager_save_employee(TEXT, JSONB) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION manager_reset_employee_pin(TEXT, TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION manager_change_password(TEXT, TEXT, TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION manager_archive_employee(TEXT, TEXT, BOOLEAN) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION manager_delete_employee(TEXT, TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION manager_upsert_shifts(TEXT, JSONB) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION manager_delete_shifts(TEXT, TEXT, TEXT, TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION manager_update_app_config(TEXT, JSONB) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION create_shift_request_secure(TEXT, JSONB) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION update_shift_request_secure(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated, service_role;

-- ----------------------------------------------------------------
-- NOTA DI RIPRISTINO EMERGENZA (SOLO SQL EDITOR / SERVICE ROLE)
-- In caso di smarrimento password Direzione, eseguire dal SQL Editor Supabase:
--   UPDATE employees SET pin = 'admin', has_custom_pin = FALSE
--   WHERE email IN ('vittore@nicora.eu', 'vittore@nicoragarden.it');
--   DELETE FROM manager_sessions;
-- ----------------------------------------------------------------
