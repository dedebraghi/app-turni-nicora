import { Employee, LocationId, Shift, ShiftRequest, ShiftRequestStatus } from '../domain/types';
import {
  getStoredEmployeeToken,
  getStoredManagerToken,
  getStoredSessionToken,
  isFallbackManagerToken,
  isMissingRpcError,
  isSupabaseConfigured,
  mapDbToEmployee,
  mapDbToRequest,
  mapDbToShift,
  mapEmployeeToDb,
  mapRequestToDb,
  mapShiftToDb,
  supabase,
} from './supabaseClient';
import {
  loadStoredEmployees,
  loadStoredRequests,
  loadStoredShifts,
  saveStoredEmployees,
  saveStoredRequests,
  saveStoredShifts,
} from './storageService';
import { INITIAL_EMPLOYEES, MANAGER_MASTER_PASSWORD } from '../domain/mockData';
import { matchesPin } from '../domain/pin';

const LOCAL_EMP_OVERRIDES_KEY = 'nicora_v5_emp_overrides';

function loadLocalEmployeeOverrides(): Record<string, Partial<Employee> & { _deleted?: boolean }> {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(LOCAL_EMP_OVERRIDES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return parsed;
        }
      }
    }
  } catch {
    // ignore
  }
  return {};
}

function saveLocalEmployeeOverrides(
  overrides: Record<string, Partial<Employee> & { _deleted?: boolean }>
): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(LOCAL_EMP_OVERRIDES_KEY, JSON.stringify(overrides));
    }
  } catch {
    // ignore
  }
}

function setLocalEmployeeOverride(
  empId: string,
  patch: Partial<Employee> & { _deleted?: boolean }
): void {
  const current = loadLocalEmployeeOverrides();
  current[empId] = { ...(current[empId] || {}), ...patch };
  saveLocalEmployeeOverrides(current);
}

function clearLocalEmployeeOverride(empId: string): void {
  const current = loadLocalEmployeeOverrides();
  if (empId in current) {
    delete current[empId];
    saveLocalEmployeeOverrides(current);
  }
}

/**
 * Informazioni sullo stato di connessione a Supabase
 */
export const getCloudStatus = () => {
  return {
    isConfigured: isSupabaseConfigured,
    provider: isSupabaseConfigured ? 'Supabase PostgreSQL Cloud' : 'Locale (localStorage)',
  };
};

/**
 * Carica l'elenco collaboratori da Supabase con fallback a cache locale
 */
export const fetchCloudEmployees = async (tokenOverride?: string): Promise<Employee[]> => {
  if (!isSupabaseConfigured || !supabase) {
    return loadStoredEmployees();
  }

  try {
    const sessionToken = tokenOverride ?? getStoredSessionToken();
    let data: any[] | null = null;
    let error: any = null;
    let usedLoginDirectoryOnly = false;

    if (sessionToken && !isFallbackManagerToken(sessionToken)) {
      const rpcRes = await supabase.rpc('get_authenticated_employees', { p_token: sessionToken });
      if (!rpcRes.error && Array.isArray(rpcRes.data)) {
        data = rpcRes.data;
      } else if (rpcRes.error && !isMissingRpcError(rpcRes.error)) {
        error = rpcRes.error;
      }
    } else {
      const dirRes = await supabase.rpc('get_login_directory');
      if (!dirRes.error && Array.isArray(dirRes.data)) {
        data = dirRes.data;
        usedLoginDirectoryOnly = true;
      } else if (dirRes.error && !isMissingRpcError(dirRes.error)) {
        error = dirRes.error;
      }
    }

    // Fallback retrocompatibile solo se la migration v2 non è ancora stata eseguita su Supabase
    if (data === null && !error) {
      const res = await supabase
        .from('employees')
        .select('id, name, location_id, role, skills, avatar, email, phone, is_manager, contract_hours, is_active, has_custom_pin')
        .order('name');
      data = res.data as any;
      error = res.error;

      if (error) {
        const fallbackRes = await supabase
          .from('employees')
          .select('id, name, location_id, role, skills, avatar, email, phone, is_manager, contract_hours, is_active')
          .order('name');
        data = fallbackRes.data as any;
        error = fallbackRes.error;
      }
    }

    if (error) throw error;
    if (data && data.length > 0) {
      const overrides = loadLocalEmployeeOverrides();
      const mapped = data
        .filter((row: any) => !row.id?.startsWith('sys-') && !overrides[row.id]?._deleted)
        .map((row: any) => {
          const emp = mapDbToEmployee(row);
          if (emp.id === 'emp-gz-5' && emp.contractHours === 30) {
            emp.contractHours = 40;
          }
          if (emp.id === 'emp-gz-3' && (emp.name === 'Teo' || emp.avatar === 'TE')) {
            emp.name = 'Matteo F.';
            emp.avatar = 'MF';
            if (emp.email === 'teo@nicoragarden.it') emp.email = 'matteo.f@nicoragarden.it';
          }
          if (emp.id === 'emp-va-6' && (emp.name === 'Matteo' || emp.avatar === 'MO')) {
            emp.name = 'Matteo Z.';
            emp.avatar = 'MZ';
            if (emp.email === 'matteo@nicoragarden.it') emp.email = 'matteo.z@nicoragarden.it';
          }
          if (emp.id === 'emp-va-1' && overrides['emp-va-1']?.isManager === undefined) {
            emp.isManager = false;
          }
          const localOverride = overrides[emp.id];
          if (localOverride) {
            const { _deleted: _, ...restOverride } = localOverride;
            return { ...emp, ...restOverride };
          }
          return emp;
        });

      // Integra eventuali collaboratori (es. archiviati) presenti in INITIAL_EMPLOYEES se non ancora sul DB
      for (const initEmp of INITIAL_EMPLOYEES) {
        if (!overrides[initEmp.id]?._deleted && !mapped.some((e) => e.id === initEmp.id)) {
          const localOverride = overrides[initEmp.id];
          if (localOverride) {
            const { _deleted: _, ...restOverride } = localOverride;
            mapped.push({ ...initEmp, ...restOverride });
          } else {
            mapped.push(initEmp);
          }
        }
      }

      // Non sovrascrivere la cache locale completa (skills / ore contratto) con la sola directory anonima di login
      if (!usedLoginDirectoryOnly) {
        saveStoredEmployees(mapped);
      }
      return mapped;
    } else {
      return INITIAL_EMPLOYEES;
    }
  } catch (err) {
    console.warn('[Supabase] Fallback a cache locale per i collaboratori:', err);
  }

  return loadStoredEmployees();
};

/**
 * Salva o aggiorna un collaboratore su Supabase e storage locale (senza sovrascrivere il PIN esistente)
 */
export const saveCloudEmployee = async (emp: Employee): Promise<{ success: boolean; error?: string }> => {
  const current = loadStoredEmployees();
  const exists = current.some((e) => e.id === emp.id);
  const updated = exists
    ? current.map((e) => (e.id === emp.id ? emp : e))
    : [emp, ...current];
  saveStoredEmployees(updated);

  if (!isSupabaseConfigured || !supabase) {
    const token = getStoredManagerToken();
    if (token) {
      setLocalEmployeeOverride(emp.id, emp);
      return { success: true };
    }
    return { success: false, error: 'Database Supabase Cloud non raggiungibile.' };
  }

  try {
    const row = mapEmployeeToDb(emp);
    const token = getStoredManagerToken();

    if (token && !isFallbackManagerToken(token)) {
      const { data: rpcRes, error: rpcErr } = await supabase.rpc('manager_save_employee', {
        p_token: token,
        p_employee: row,
      });
      if (!rpcErr && rpcRes) {
        if ((rpcRes as any).success) {
          clearLocalEmployeeOverride(emp.id);
          return { success: true };
        }
        return { success: false, error: (rpcRes as any).error || 'Sessione Direzione non autorizzata' };
      }
    }

    const { error } = await supabase
      .from('employees')
      .upsert(row, { onConflict: 'id' });

    if (error) {
      if (isFallbackManagerToken(token)) {
        setLocalEmployeeOverride(emp.id, emp);
        return { success: true };
      }
      throw error;
    }
    clearLocalEmployeeOverride(emp.id);
    return { success: true };
  } catch (err: any) {
    const token = getStoredManagerToken();
    if (isFallbackManagerToken(token)) {
      setLocalEmployeeOverride(emp.id, emp);
      return { success: true };
    }
    console.error('[Supabase] Errore salvataggio collaboratore:', err);
    return { success: false, error: err.message || 'Errore salvataggio collaboratore' };
  }
};

/**
 * Reimposta il PIN di un collaboratore a '1234' (azione riservata alla Direzione)
 */
export const resetCloudEmployeePin = async (
  empId: string
): Promise<{ success: boolean; error?: string }> => {
  const current = loadStoredEmployees();
  const updated = current.map((e) =>
    e.id === empId ? { ...e, password: '1234', hasCustomPin: false } : e
  );
  saveStoredEmployees(updated);

  if (!isSupabaseConfigured || !supabase) {
    const token = getStoredManagerToken();
    if (token) {
      setLocalEmployeeOverride(empId, { password: '1234', hasCustomPin: false });
      return { success: true };
    }
    return { success: false, error: 'Database Supabase Cloud non raggiungibile.' };
  }

  try {
    const token = getStoredManagerToken();
    if (token && !isFallbackManagerToken(token)) {
      const { data: rpcRes, error: rpcErr } = await supabase.rpc('manager_reset_employee_pin', {
        p_token: token,
        p_employee_id: empId,
      });
      if (!rpcErr && rpcRes) {
        if ((rpcRes as any).success) {
          setLocalEmployeeOverride(empId, { password: '1234', hasCustomPin: false });
          return { success: true };
        }
        return { success: false, error: (rpcRes as any).error || 'Non autorizzato' };
      }
    }

    const { error } = await supabase
      .from('employees')
      .update({ pin: '1234', has_custom_pin: false, updated_at: new Date().toISOString() })
      .eq('id', empId);

    if (error) {
      if (isFallbackManagerToken(token)) {
        setLocalEmployeeOverride(empId, { password: '1234', hasCustomPin: false });
        return { success: true };
      }
      throw error;
    }
    setLocalEmployeeOverride(empId, { password: '1234', hasCustomPin: false });
    return { success: true };
  } catch (err: any) {
    const token = getStoredManagerToken();
    if (isFallbackManagerToken(token)) {
      setLocalEmployeeOverride(empId, { password: '1234', hasCustomPin: false });
      return { success: true };
    }
    console.error('[Supabase] Errore reset PIN collaboratore:', err);
    return { success: false, error: err.message || 'Errore reset PIN' };
  }
};

/**
 * Cambia il PIN personale del collaboratore (verifica il vecchio PIN lato DB tramite RPC)
 */
export const changeCloudEmployeePin = async (
  empId: string,
  oldPin: string,
  newPin: string
): Promise<{ success: boolean; error?: string }> => {
  if (!isSupabaseConfigured || !supabase) {
    const current = loadStoredEmployees();
    const updated = current.map((e) =>
      e.id === empId ? { ...e, password: newPin.trim(), hasCustomPin: true } : e
    );
    saveStoredEmployees(updated);
    setLocalEmployeeOverride(empId, { password: newPin.trim(), hasCustomPin: true });
    return { success: true };
  }

  try {
    const { data: rpcRes, error: rpcErr } = await supabase.rpc('change_employee_pin', {
      p_employee_id: empId,
      p_old_pin: oldPin,
      p_new_pin: newPin.trim(),
    });

    if (rpcErr) throw rpcErr;
    if (rpcRes && typeof (rpcRes as any).success === 'boolean') {
      if ((rpcRes as any).success) {
        const current = loadStoredEmployees();
        const updated = current.map((e) =>
          e.id === empId ? { ...e, password: undefined, hasCustomPin: true } : e
        );
        saveStoredEmployees(updated);
        const existingOverrides = loadLocalEmployeeOverrides();
        if (existingOverrides[empId]) {
          setLocalEmployeeOverride(empId, { password: undefined, hasCustomPin: true });
        }
        return { success: true };
      }
      return {
        success: false,
        error: (rpcRes as any).error || 'Impossibile aggiornare il PIN',
      };
    }

    return { success: false, error: 'Risposta non valida dal server' };
  } catch (err: any) {
    console.error('[Supabase] Errore cambio PIN collaboratore:', err);
    return { success: false, error: err.message || 'Errore durante il cambio PIN' };
  }
};

/**
 * Cambia la password della Direzione tramite RPC protetta
 */
export const changeCloudManagerPassword = async (
  oldPassword: string,
  newPassword: string
): Promise<{ success: boolean; error?: string }> => {
  if (!isSupabaseConfigured || !supabase) {
    return { success: true };
  }

  try {
    const token = getStoredManagerToken();
    if (!token) {
      return { success: false, error: 'Sessione Direzione non valida. Effettua nuovamente il login.' };
    }
    if (isFallbackManagerToken(token)) {
      return { success: true };
    }

    const { data: rpcRes, error: rpcErr } = await supabase.rpc('manager_change_password', {
      p_token: token,
      p_old_password: oldPassword,
      p_new_password: newPassword.trim(),
    });

    if (rpcErr) throw rpcErr;
    if (rpcRes && (rpcRes as any).success) {
      return { success: true };
    }
    return {
      success: false,
      error: (rpcRes as any)?.error || 'Impossibile aggiornare la password Direzione',
    };
  } catch (err: any) {
    console.error('[Supabase] Errore cambio password Direzione:', err);
    return { success: false, error: err.message || 'Errore durante il cambio password' };
  }
};

/**
 * Archivia (soft-delete) o riattiva un collaboratore
 */
export const archiveCloudEmployee = async (
  empId: string,
  isActive: boolean
): Promise<{ success: boolean; error?: string }> => {
  const current = loadStoredEmployees();
  const updated = current.map((e) => (e.id === empId ? { ...e, isActive } : e));
  saveStoredEmployees(updated);

  if (!isSupabaseConfigured || !supabase) {
    const token = getStoredManagerToken();
    if (token) {
      setLocalEmployeeOverride(empId, { isActive });
      return { success: true };
    }
    return { success: false, error: 'Database Supabase Cloud non raggiungibile.' };
  }

  try {
    const token = getStoredManagerToken();
    if (token && !isFallbackManagerToken(token)) {
      const { data: rpcRes, error: rpcErr } = await supabase.rpc('manager_archive_employee', {
        p_token: token,
        p_employee_id: empId,
        p_is_active: isActive,
      });
      if (!rpcErr && rpcRes) {
        if ((rpcRes as any).success) return { success: true };
        return { success: false, error: (rpcRes as any).error || 'Sessione Direzione non valida' };
      }
    }

    const { error } = await supabase
      .from('employees')
      .update({ is_active: isActive, updated_at: new Date().toISOString() })
      .eq('id', empId);

    if (error) {
      if (isFallbackManagerToken(token)) {
        setLocalEmployeeOverride(empId, { isActive });
        return { success: true };
      }
      throw error;
    }
    return { success: true };
  } catch (err: any) {
    const token = getStoredManagerToken();
    if (isFallbackManagerToken(token)) {
      setLocalEmployeeOverride(empId, { isActive });
      return { success: true };
    }
    console.error('[Supabase] Errore archiviazione collaboratore:', err);
    return { success: false, error: err.message };
  }
};

/**
 * Elimina definitivamente un collaboratore (hard-delete) e pulisce i turni/richieste associati
 */
export const deleteCloudEmployee = async (
  empId: string
): Promise<{ success: boolean; error?: string }> => {
  const currentEmps = loadStoredEmployees();
  saveStoredEmployees(currentEmps.filter((e) => e.id !== empId));

  const currentShifts = loadStoredShifts();
  saveStoredShifts(currentShifts.filter((s) => s.employeeId !== empId));

  const currentReqs = loadStoredRequests();
  saveStoredRequests(
    currentReqs.filter((r) => r.requesterId !== empId && r.targetEmployeeId !== empId)
  );

  if (!isSupabaseConfigured || !supabase) {
    const token = getStoredManagerToken();
    if (token) {
      setLocalEmployeeOverride(empId, { _deleted: true });
      return { success: true };
    }
    return { success: false, error: 'Database Supabase Cloud non raggiungibile.' };
  }

  try {
    const token = getStoredManagerToken();
    if (token && !isFallbackManagerToken(token)) {
      const { data: rpcRes, error: rpcErr } = await supabase.rpc('manager_delete_employee', {
        p_token: token,
        p_employee_id: empId,
      });
      if (!rpcErr && rpcRes) {
        if ((rpcRes as any).success) {
          clearLocalEmployeeOverride(empId);
          return { success: true };
        }
        return { success: false, error: (rpcRes as any).error || 'Sessione Direzione non valida' };
      }
    }

    await supabase.from('shifts').delete().eq('employee_id', empId);
    await supabase
      .from('shift_requests')
      .delete()
      .or(`requester_id.eq.${empId},target_employee_id.eq.${empId}`);
    const { error } = await supabase.from('employees').delete().eq('id', empId);

    if (error) {
      if (isFallbackManagerToken(token)) {
        setLocalEmployeeOverride(empId, { _deleted: true });
        return { success: true };
      }
      throw error;
    }
    clearLocalEmployeeOverride(empId);
    return { success: true };
  } catch (err: any) {
    const token = getStoredManagerToken();
    if (isFallbackManagerToken(token)) {
      setLocalEmployeeOverride(empId, { _deleted: true });
      return { success: true };
    }
    console.error('[Supabase] Errore eliminazione definitiva collaboratore:', err);
    return { success: false, error: err.message };
  }
};

/**
 * Carica i turni da Supabase con fallback a cache locale
 */
export const fetchCloudShifts = async (tokenOverride?: string): Promise<Shift[]> => {
  if (!isSupabaseConfigured || !supabase) {
    return loadStoredShifts();
  }

  const sessionToken = tokenOverride ?? getStoredSessionToken();
  if (!sessionToken || isFallbackManagerToken(sessionToken)) {
    // Nessuna lettura turni prima del login
    return [];
  }

  try {
    let data: any[] | null = null;
    let error: any = null;

    const [rpcRes, pubMonths] = await Promise.all([
      supabase.rpc('get_authenticated_shifts', { p_token: sessionToken }),
      fetchCloudPublishedMonths(sessionToken),
    ]);

    if (!rpcRes.error && Array.isArray(rpcRes.data)) {
      data = rpcRes.data;
    } else if (isMissingRpcError(rpcRes.error)) {
      const directRes = await supabase.from('shifts').select('*').order('date', { ascending: true });
      data = directRes.data as any;
      error = directRes.error;
    } else {
      error = rpcRes.error;
    }

    if (error) throw error;

    // Se non c'è alcun mese pubblicato sul cloud e non c'è una bozza locale attiva,
    // garantiamo stato pulito ("brado") ignorando eventuali turni di test orfani sul DB
    const hasLocalDrafts = (() => {
      try {
        const raw = localStorage.getItem('nicora_v2_generated_drafts');
        if (raw) {
          const parsed = JSON.parse(raw);
          return Object.keys(parsed || {}).length > 0;
        }
      } catch {
        // ignore
      }
      return false;
    })();

    if (pubMonths.size === 0 && !hasLocalDrafts) {
      return [];
    }

    if (data && data.length > 0) {
      const mapped = data.map(mapDbToShift).filter((s) => s.employeeId !== 'emp-gz-4');
      saveStoredShifts(mapped);
      return mapped;
    } else {
      return [];
    }
  } catch (err) {
    console.warn('[Supabase] Fallback a cache locale per i turni:', err);
  }

  return loadStoredShifts();
};

/**
 * Cancella i turni da Supabase e da cache locale
 */
export const deleteCloudShifts = async (
  locationId?: LocationId,
  startDate?: string,
  endDate?: string
): Promise<{ success: boolean; error?: string }> => {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Database Supabase Cloud non raggiungibile.' };
  }
  try {
    const token = getStoredManagerToken();
    if (token && !isFallbackManagerToken(token)) {
      const { data: rpcRes, error: rpcErr } = await supabase.rpc('manager_delete_shifts', {
        p_token: token,
        p_location_id: locationId || null,
        p_start_date: startDate || null,
        p_end_date: endDate || null,
      });
      if (!rpcErr && rpcRes) {
        if ((rpcRes as any).success) return { success: true };
        return { success: false, error: (rpcRes as any).error || 'Sessione Direzione non valida' };
      }
    }

    let query = supabase.from('shifts').delete();
    if (locationId) query = query.eq('location_id', locationId);
    if (startDate) query = query.gte('date', startDate);
    if (endDate) query = query.lte('date', endDate);
    if (!locationId && !startDate) query = query.neq('id', 'placeholder_non_existent');
    const { error } = await query;
    if (error) {
      if (isFallbackManagerToken(token)) {
        return { success: true };
      }
      throw error;
    }
    return { success: true };
  } catch (err: any) {
    const token = getStoredManagerToken();
    if (isFallbackManagerToken(token)) {
      return { success: true };
    }
    console.error('[Supabase] Errore cancellazione turni:', err);
    return { success: false, error: err.message };
  }
};

/**
 * Carica le richieste da Supabase con fallback a cache locale
 */
export const fetchCloudRequests = async (tokenOverride?: string): Promise<ShiftRequest[]> => {
  if (!isSupabaseConfigured || !supabase) {
    return loadStoredRequests();
  }

  const sessionToken = tokenOverride ?? getStoredSessionToken();
  if (!sessionToken || isFallbackManagerToken(sessionToken)) {
    // Nessuna lettura richieste/dati sanitari prima del login
    return [];
  }

  try {
    let data: any[] | null = null;
    let error: any = null;

    const rpcRes = await supabase.rpc('get_authenticated_requests', { p_token: sessionToken });
    if (!rpcRes.error && Array.isArray(rpcRes.data)) {
      data = rpcRes.data;
    } else if (isMissingRpcError(rpcRes.error)) {
      const directRes = await supabase
        .from('shift_requests')
        .select('*')
        .not('id', 'in', '("req-1","req-2","req-3","req-4")')
        .order('created_at', { ascending: false });
      data = directRes.data as any;
      error = directRes.error;
    } else {
      error = rpcRes.error;
    }

    if (error) throw error;
    if (data) {
      const mapped = data
        .filter((r: any) => !['req-1', 'req-2', 'req-3', 'req-4'].includes(r.id))
        .map(mapDbToRequest);
      saveStoredRequests(mapped);
      return mapped;
    }
  } catch (err) {
    console.warn('[Supabase] Fallback a cache locale per le richieste:', err);
  }

  return loadStoredRequests();
};

/**
 * Salva i turni su Supabase e in cache locale (Cloud-First con Cache Offline)
 */
export const saveCloudShifts = async (shifts: Shift[]): Promise<{ success: boolean; error?: string }> => {
  // Normalizza gli ID e deduplica per (employeeId, date) mantenendo l'ultima versione
  const dedupMap = new Map<string, Shift>();
  for (const s of shifts) {
    if (!s.employeeId || !s.date) continue;
    const key = `${s.employeeId}_${s.date}`;
    dedupMap.set(key, {
      ...s,
      id: `shift-${s.employeeId}-${s.date}`,
    });
  }
  const normalizedShifts = Array.from(dedupMap.values());

  // Unisci con i turni correnti in memoria per non sovrascrivere mesi storici se viene salvato solo un delta
  const current = loadStoredShifts();
  const keySet = new Set(normalizedShifts.map((s) => `${s.employeeId}_${s.date}`));
  const merged = [
    ...current.filter((s) => !keySet.has(`${s.employeeId}_${s.date}`)),
    ...normalizedShifts,
  ];
  saveStoredShifts(merged);

  if (!isSupabaseConfigured || !supabase) {
    return {
      success: false,
      error: 'Database Supabase Cloud non raggiungibile. I turni sono stati memorizzati solo temporaneamente nella cache locale di questo browser.',
    };
  }

  try {
    const rows = normalizedShifts.map(mapShiftToDb);
    const CHUNK_SIZE = 100;
    const token = getStoredManagerToken();

    for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
      const chunk = rows.slice(i, i + CHUNK_SIZE);

      if (token && !isFallbackManagerToken(token)) {
        const { data: rpcRes, error: rpcErr } = await supabase.rpc('manager_upsert_shifts', {
          p_token: token,
          p_shifts: chunk,
        });
        if (!rpcErr && rpcRes) {
          if (!(rpcRes as any).success) {
            throw new Error((rpcRes as any).error || 'Sessione Direzione non valida');
          }
          continue;
        }
      }

      const { error } = await supabase
        .from('shifts')
        .upsert(chunk, { onConflict: 'employee_id,date' });

      if (error) {
        if (isFallbackManagerToken(token)) {
          return { success: true };
        }
        throw error;
      }
    }
    return { success: true };
  } catch (err: any) {
    const token = getStoredManagerToken();
    if (isFallbackManagerToken(token)) {
      return { success: true };
    }
    console.error('[Supabase] Errore sincronizzazione turni:', err);
    return { success: false, error: err.message || 'Errore sincronizzazione Cloud' };
  }
};

/**
 * Invia una richiesta ferie o scambio turno a Supabase
 */
export const saveCloudRequest = async (req: ShiftRequest): Promise<{ success: boolean; error?: string }> => {
  const current = loadStoredRequests();
  const updated = [req, ...current.filter((r) => r.id !== req.id)];
  saveStoredRequests(updated);

  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Database Supabase Cloud non raggiungibile.' };
  }

  try {
    const row = mapRequestToDb(req);
    const sessionToken = getStoredSessionToken();
    if (sessionToken && !isFallbackManagerToken(sessionToken)) {
      const { data: rpcRes, error: rpcErr } = await supabase.rpc('create_shift_request_secure', {
        p_token: sessionToken,
        p_request: row,
      });
      if (!rpcErr && rpcRes) {
        if ((rpcRes as any).success) return { success: true };
        return { success: false, error: (rpcRes as any).error || 'Sessione non autorizzata' };
      }
      if (rpcErr && !isMissingRpcError(rpcErr)) {
        throw rpcErr;
      }
    }

    const { error } = await supabase
      .from('shift_requests')
      .upsert(row, { onConflict: 'id' });

    if (error) throw error;
    return { success: true };
  } catch (err: any) {
    console.error('[Supabase] Errore inserimento richiesta:', err);
    return { success: false, error: err.message || 'Errore salvataggio richiesta' };
  }
};

/**
 * Aggiorna lo stato di una richiesta (approvata/rifiutata dalla Direzione o concordata tra colleghi)
 */
export const updateCloudRequestStatus = async (
  requestId: string,
  status: ShiftRequestStatus,
  managerNote?: string,
  colleagueNote?: string
): Promise<{ success: boolean; error?: string }> => {
  const current = loadStoredRequests();
  const updated = current.map((r) =>
    r.id === requestId
      ? {
          ...r,
          status,
          managerNote: managerNote !== undefined ? managerNote : r.managerNote,
          colleagueNote: colleagueNote !== undefined ? colleagueNote : r.colleagueNote,
        }
      : r
  );
  saveStoredRequests(updated);

  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Database Supabase Cloud non raggiungibile.' };
  }

  try {
    const targetReq = updated.find((r) => r.id === requestId);
    const row = targetReq
      ? mapRequestToDb(targetReq)
      : (() => {
          let dbStatus = status;
          let note = managerNote || '';
          if (status === 'pending_colleague') {
            dbStatus = 'pending';
            note = (note ? note + ' ' : '') + '[STATO_COLLEGA:pending]';
          } else if (status === 'rejected_colleague') {
            dbStatus = 'rejected';
            note = (note ? note + ' ' : '') + '[STATO_COLLEGA:rejected]';
          }
          return {
            status: dbStatus,
            manager_note: note.trim() || null,
          };
        })();

    const managerToken = getStoredManagerToken();
    const employeeToken = getStoredEmployeeToken();
    const hasValidMgr = Boolean(managerToken && !isFallbackManagerToken(managerToken));
    const hasValidEmp = Boolean(employeeToken && !isFallbackManagerToken(employeeToken));

    if (hasValidMgr || hasValidEmp) {
      const { data: rpcRes, error: rpcErr } = await supabase.rpc('update_shift_request_secure', {
        p_request_id: requestId,
        p_status: row.status,
        p_manager_note: row.manager_note,
        p_token: hasValidMgr ? managerToken : null,
        p_employee_id: null,
        p_employee_pin: null,
        p_employee_token: hasValidEmp ? employeeToken : null,
      });

      if (!rpcErr && rpcRes) {
        if ((rpcRes as any).success) return { success: true };
        return { success: false, error: (rpcRes as any).error || 'Operazione non autorizzata' };
      }
      if (rpcErr && !isMissingRpcError(rpcErr)) {
        throw rpcErr;
      }
    }

    const { error } = await supabase
      .from('shift_requests')
      .update({ status: row.status, manager_note: row.manager_note })
      .eq('id', requestId);

    if (error) throw error;
    return { success: true };
  } catch (err: any) {
    console.error('[Supabase] Errore aggiornamento richiesta:', err);
    return { success: false, error: err.message || 'Errore aggiornamento' };
  }
};

/**
 * Verifica PIN per il login collaboratore
 */
export const verifyEmployeePin = async (
  employee: Employee,
  enteredPin: string
): Promise<boolean> => {
  if (isSupabaseConfigured && supabase) {
    try {
      // Verifica via RPC protetta con rate-limit lato DB (Postgres SECURITY DEFINER - no leak di pin)
      const { data: rpcResult, error: rpcError } = await supabase.rpc('verify_employee_pin', {
        p_employee_id: employee.id,
        p_pin: enteredPin,
      });

      if (!rpcError && typeof rpcResult === 'boolean') {
        return rpcResult;
      }
    } catch (err) {
      console.warn('[Supabase] Errore verifica PIN remoto via RPC:', err);
    }
  }

  return matchesPin(employee.password, enteredPin);
};

/**
 * Autentica il collaboratore via RPC e restituisce token sessione server-side.
 * Fallback retrocompatibile a verify_employee_pin se migration v2 non ancora eseguita.
 */
export const authenticateCloudEmployee = async (
  employee: Employee,
  enteredPin: string
): Promise<{ success: boolean; employeeToken?: string; managerToken?: string; error?: string; locked?: boolean }> => {
  if (isSupabaseConfigured && supabase) {
    try {
      const { data: authData, error: authErr } = await supabase.rpc('authenticate_employee', {
        p_employee_id: employee.id,
        p_pin: enteredPin,
      });

      if (!authErr && authData && typeof (authData as any).success === 'boolean') {
        if ((authData as any).success) {
          return {
            success: true,
            employeeToken: (authData as any).employeeToken || undefined,
            managerToken: (authData as any).managerToken || undefined,
          };
        }
        return {
          success: false,
          error: (authData as any).error || 'PIN non corretto',
          locked: Boolean((authData as any).locked),
        };
      }

      // Fallback solo se authenticate_employee non esiste ancora sul DB
      if (isMissingRpcError(authErr)) {
        const isValid = await verifyEmployeePin(employee, enteredPin);
        if (!isValid) {
          return { success: false, error: 'PIN non corretto' };
        }
        let mgrToken: string | undefined;
        if (employee.isManager && employee.email) {
          const mgrRes = await authenticateCloudManager(employee.email, enteredPin);
          if (mgrRes.success) mgrToken = mgrRes.token;
        }
        return { success: true, managerToken: mgrToken };
      }

      return { success: false, error: 'Impossibile verificare il PIN con il server.' };
    } catch (err) {
      console.warn('[Supabase] Errore autenticazione collaboratore:', err);
      return { success: false, error: 'Errore di connessione durante la verifica del PIN.' };
    }
  }

  const ok = matchesPin(employee.password, enteredPin);
  return {
    success: ok,
    employeeToken: ok ? 'local-offline-employee-token' : undefined,
    managerToken: ok && employee.isManager ? 'local-offline-manager-token' : undefined,
    error: ok ? undefined : 'PIN non corretto',
  };
};

/**
 * Revoca lato server i token di sessione al logout.
 */
export const logoutCloudSession = async (tokens: Array<string | undefined>): Promise<void> => {
  if (!isSupabaseConfigured || !supabase) return;
  const uniqueTokens = Array.from(
    new Set(tokens.filter((t): t is string => Boolean(t && !isFallbackManagerToken(t))))
  );
  for (const token of uniqueTokens) {
    try {
      await supabase.rpc('logout_session', { p_token: token });
    } catch {
      // ignora se logout_session non ancora presente sul DB
    }
  }
};

/**
 * Autentica la Direzione su Supabase restituendo il token crittografico di sessione.
 * Nessuna master password hardcoded e nessun bypass client-side quando Supabase è attivo.
 */
export const authenticateCloudManager = async (
  email: string,
  enteredPassword: string
): Promise<{ success: boolean; token?: string; employeeToken?: string; error?: string; locked?: boolean }> => {
  const normalizedEmail = email.trim().toLowerCase();

  if (isSupabaseConfigured && supabase) {
    try {
      const { data: authData, error: authErr } = await supabase.rpc('authenticate_manager', {
        p_email: normalizedEmail,
        p_password: enteredPassword,
      });

      if (!authErr && authData && typeof (authData as any).success === 'boolean') {
        if ((authData as any).success) {
          return {
            success: true,
            token: (authData as any).token,
            employeeToken: (authData as any).employeeToken,
          };
        }
        return {
          success: false,
          error: (authData as any).error || 'Password Direzione non corretta',
          locked: Boolean((authData as any).locked),
        };
      }

      // Fallback solo se authenticate_manager non esiste ancora ma c'è verify_manager_password
      if (isMissingRpcError(authErr)) {
        const { data: rpcResult, error: rpcError } = await supabase.rpc('verify_manager_password', {
          p_email: normalizedEmail,
          p_password: enteredPassword,
        });
        if (!rpcError && typeof rpcResult === 'boolean') {
          return {
            success: rpcResult,
            error: rpcResult ? undefined : 'Password Direzione non corretta',
          };
        }
      }

      return { success: false, error: 'Impossibile verificare le credenziali con il server.' };
    } catch (err) {
      console.warn('[Supabase] Errore autenticazione direzione remota:', err);
      return { success: false, error: 'Impossibile verificare le credenziali con il server.' };
    }
  }

  // Modalità esclusivamente test/offline (senza Supabase configurato)
  const storedEmps = loadStoredEmployees();
  const localMgr = storedEmps.find(
    (e) =>
      (e.isManager || e.isOwner) &&
      (e.email?.toLowerCase() === normalizedEmail ||
        (normalizedEmail === 'vittore@nicora.eu' && e.email?.toLowerCase() === 'vittore@nicoragarden.it') ||
        (normalizedEmail === 'vittore@nicoragarden.it' && e.email?.toLowerCase() === 'vittore@nicora.eu'))
  );
  const isOfflineValid = Boolean(
    localMgr &&
      ((!localMgr.hasCustomPin && (enteredPassword === MANAGER_MASTER_PASSWORD || enteredPassword === '1234')) ||
        matchesPin(localMgr.password, enteredPassword))
  );
  return {
    success: isOfflineValid,
    token: isOfflineValid ? 'local-offline-manager-token' : undefined,
    error: isOfflineValid ? undefined : 'Password Direzione non corretta',
  };
};

/**
 * Verifica se il token di sessione Manager salvato in localStorage è realmente valido sul server.
 * Quando Supabase è attivo, rifiuta sempre token di fallback client-side.
 */
export const verifyManagerSessionToken = async (token?: string): Promise<boolean> => {
  if (!isSupabaseConfigured || !supabase) {
    return Boolean(token);
  }
  if (!token || token.trim().length < 16 || isFallbackManagerToken(token.trim())) {
    return false;
  }
  try {
    const { data, error } = await supabase.rpc('is_valid_manager_session', {
      p_token: token.trim(),
    });
    if (!error && typeof data === 'boolean') {
      return data;
    }
  } catch (err) {
    console.warn('[Supabase] Errore verifica sessione manager:', err);
  }
  return false;
};

/**
 * Compatibilità con chiamate booleane legacy
 */
export const verifyManagerPassword = async (
  email: string,
  enteredPassword: string
): Promise<boolean> => {
  const res = await authenticateCloudManager(email, enteredPassword);
  return res.success;
};

/**
 * Carica da Supabase l'elenco dei mesi ufficialmente pubblicati (location + anno + mese).
 * Legge lo stato centralizzato dal record 'sys-app-config' sul cloud.
 * Usato per sincronizzare lo stato di pubblicazione cross-device per tutti i dispositivi.
 */
export const fetchCloudPublishedMonths = async (tokenOverride?: string): Promise<Set<string>> => {
  const result = new Set<string>();

  if (!isSupabaseConfigured || !supabase) {
    return result;
  }

  try {
    const sessionToken = tokenOverride ?? getStoredSessionToken();
    let skillsObj: any = null;

    if (sessionToken && !isFallbackManagerToken(sessionToken)) {
      const { data: cfgData, error: cfgErr } = await supabase.rpc('get_app_config_secure', {
        p_token: sessionToken,
      });
      if (!cfgErr && cfgData && typeof cfgData === 'object') {
        skillsObj = cfgData;
      } else if (isMissingRpcError(cfgErr)) {
        const { data: configData } = await supabase
          .from('employees')
          .select('skills')
          .eq('id', 'sys-app-config')
          .maybeSingle();
        skillsObj = configData?.skills || null;
      }
    } else {
      const { data: configData } = await supabase
        .from('employees')
        .select('skills')
        .eq('id', 'sys-app-config')
        .maybeSingle();
      skillsObj = configData?.skills || null;
    }

    if (skillsObj && Array.isArray(skillsObj.published_months)) {
      for (const m of skillsObj.published_months) {
        if (typeof m === 'string') {
          result.add(m);
        }
      }
    }
  } catch (err) {
    console.warn('[Supabase] Errore caricamento mesi pubblicati dal cloud:', err);
  }

  return result;
};

/**
 * Pubblica ufficialmente un mese su Supabase Cloud (sys-app-config).
 * Rende i turni di quel mese immediatamente visibili a tutti i collaboratori su qualsiasi dispositivo.
 */
export const publishCloudMonth = async (
  locationId: LocationId,
  year: number,
  month: number
): Promise<{ success: boolean; error?: string }> => {
  const monthKey = `${locationId}_${year}-${String(month).padStart(2, '0')}`;

  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Database Supabase Cloud non raggiungibile.' };
  }

  try {
    const token = getStoredManagerToken();
    if (!token || isFallbackManagerToken(token)) {
      return { success: false, error: 'Sessione Direzione non valida. Effettua nuovamente il login.' };
    }

    let currentSkills: any = {};
    const { data: cfgData, error: cfgErr } = await supabase.rpc('get_app_config_secure', {
      p_token: token,
    });
    if (!cfgErr && cfgData && typeof cfgData === 'object') {
      currentSkills = cfgData;
    } else if (isMissingRpcError(cfgErr)) {
      const { data } = await supabase
        .from('employees')
        .select('skills')
        .eq('id', 'sys-app-config')
        .maybeSingle();
      currentSkills = (data?.skills as any) || {};
    }

    const currentMonths: string[] = Array.isArray(currentSkills.published_months)
      ? [...currentSkills.published_months]
      : [];

    if (!currentMonths.includes(monthKey)) {
      currentMonths.push(monthKey);
    }

    const nextSkills = { ...currentSkills, published_months: currentMonths };

    const { data: rpcRes, error: rpcErr } = await supabase.rpc('manager_update_app_config', {
      p_token: token,
      p_skills: nextSkills,
    });
    if (!rpcErr && rpcRes) {
      if ((rpcRes as any).success) return { success: true };
      return { success: false, error: (rpcRes as any).error || 'Sessione Direzione non valida' };
    }
    if (rpcErr && !isMissingRpcError(rpcErr)) {
      throw rpcErr;
    }

    const { error: upsertErr } = await supabase.from('employees').upsert({
      id: 'sys-app-config',
      name: 'Configurazione Sistema',
      location_id: 'gazzada',
      role: 'Area Tecnica',
      avatar: 'CF',
      email: 'system-config@nicoragarden.local',
      is_active: false,
      skills: nextSkills,
      updated_at: new Date().toISOString(),
    });

    if (upsertErr) throw upsertErr;
    return { success: true };
  } catch (err: any) {
    console.error('[Supabase] Errore salvataggio pubblicazione mese su cloud:', err);
    return { success: false, error: err.message || 'Errore pubblicazione cloud' };
  }
};

/**
 * Carica dal cloud l'elenco degli ID di scoperture/presidi ignorati dalla Direzione.
 */
export const fetchCloudIgnoredGaps = async (tokenOverride?: string): Promise<string[]> => {
  if (!isSupabaseConfigured || !supabase) {
    return [];
  }
  try {
    const sessionToken = tokenOverride ?? getStoredSessionToken();
    let skillsObj: any = null;

    if (sessionToken && !isFallbackManagerToken(sessionToken)) {
      const { data: cfgData, error: cfgErr } = await supabase.rpc('get_app_config_secure', {
        p_token: sessionToken,
      });
      if (!cfgErr && cfgData && typeof cfgData === 'object') {
        skillsObj = cfgData;
      } else if (isMissingRpcError(cfgErr)) {
        const { data: configData } = await supabase
          .from('employees')
          .select('skills')
          .eq('id', 'sys-app-config')
          .maybeSingle();
        skillsObj = configData?.skills || null;
      }
    }

    if (skillsObj && Array.isArray(skillsObj.ignored_gaps)) {
      return skillsObj.ignored_gaps.filter((g: any) => typeof g === 'string');
    }
  } catch (err) {
    console.warn('[Supabase] Errore caricamento avvisi ignorati dal cloud:', err);
  }
  return [];
};

/**
 * Salva sul cloud l'elenco sincronizzato delle criticità/presidi ignorati.
 */
export const saveCloudIgnoredGaps = async (
  gapIds: string[]
): Promise<{ success: boolean; error?: string }> => {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Database Supabase Cloud non raggiungibile.' };
  }
  try {
    const token = getStoredManagerToken();
    if (!token || isFallbackManagerToken(token)) {
      return { success: false, error: 'Sessione Direzione non valida.' };
    }

    let currentSkills: any = {};
    const { data: cfgData, error: cfgErr } = await supabase.rpc('get_app_config_secure', {
      p_token: token,
    });
    if (!cfgErr && cfgData && typeof cfgData === 'object') {
      currentSkills = cfgData;
    } else if (isMissingRpcError(cfgErr)) {
      const { data } = await supabase
        .from('employees')
        .select('skills')
        .eq('id', 'sys-app-config')
        .maybeSingle();
      currentSkills = (data?.skills as any) || {};
    }

    const updatedSkills = {
      ...currentSkills,
      ignored_gaps: gapIds,
    };

    const { data: rpcRes, error: rpcErr } = await supabase.rpc('manager_update_app_config', {
      p_token: token,
      p_skills: updatedSkills,
    });
    if (!rpcErr && rpcRes) {
      if ((rpcRes as any).success) return { success: true };
      return { success: false, error: (rpcRes as any).error || 'Sessione Direzione non valida' };
    }
    if (rpcErr && !isMissingRpcError(rpcErr)) {
      throw rpcErr;
    }

    const { error: upsertErr } = await supabase.from('employees').upsert({
      id: 'sys-app-config',
      name: 'Configurazione Sistema',
      location_id: 'gazzada',
      role: 'Area Tecnica',
      avatar: 'CF',
      email: 'system-config@nicoragarden.local',
      is_active: false,
      skills: updatedSkills,
      updated_at: new Date().toISOString(),
    });

    if (upsertErr) throw upsertErr;
    return { success: true };
  } catch (err: any) {
    console.error('[Supabase] Errore salvataggio avvisi ignorati su cloud:', err);
    return { success: false, error: err.message || 'Errore salvataggio cloud' };
  }
};

// ==========================================
// CANALI REALTIME UNIFICATI (GAZZADA & VARESE)
// ==========================================

export interface RealtimeSubscriptionHandlers {
  onShiftChange: (payload: {
    eventType: 'INSERT' | 'UPDATE' | 'DELETE';
    newShift?: Shift;
    oldId?: string;
  }) => void;
  onRequestChange: (payload: {
    eventType: 'INSERT' | 'UPDATE' | 'DELETE';
    newRequest?: ShiftRequest;
    oldId?: string;
  }) => void;
  onConfigChange?: (publishedMonths: Set<string>) => void;
  onIgnoredGapsChange?: (ignoredGapIds: string[]) => void;
  /** Aggiornamento anagrafica collaboratore (es. cambio PIN da altro dispositivo) */
  onEmployeeChange?: (employee: Employee) => void;
}

/**
 * Attiva la sottoscrizione WebSocket Realtime su Supabase per sincronizzare
 * istantaneamente turni, richieste ferie e pubblicazione tra tutti i dispositivi.
 * Restituisce la funzione di cleanup da richiamare all'unmount.
 */
export const subscribeToRealtimeChanges = (
  handlers: RealtimeSubscriptionHandlers
): (() => void) => {
  if (!isSupabaseConfigured || !supabase) {
    return () => {};
  }

  const client = supabase;
  const channel = client
    .channel('nicora_realtime_unified')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'shifts' },
      (payload) => {
        if (payload.eventType === 'DELETE') {
          handlers.onShiftChange({
            eventType: 'DELETE',
            oldId: (payload.old as any)?.id,
          });
        } else if (payload.new) {
          const mapped = mapDbToShift(payload.new);
          handlers.onShiftChange({
            eventType: payload.eventType as 'INSERT' | 'UPDATE',
            newShift: mapped,
          });
        }
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'shift_requests' },
      (payload) => {
        if (payload.eventType === 'DELETE') {
          handlers.onRequestChange({
            eventType: 'DELETE',
            oldId: (payload.old as any)?.id,
          });
        } else if (payload.new) {
          const mapped = mapDbToRequest(payload.new);
          handlers.onRequestChange({
            eventType: payload.eventType as 'INSERT' | 'UPDATE',
            newRequest: mapped,
          });
        }
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'employees' },
      (payload) => {
        const newRecord = payload.new as any;
        if (newRecord && newRecord.id === 'sys-app-config') {
          const publishedMonths = new Set<string>();
          if (newRecord.skills && Array.isArray(newRecord.skills.published_months)) {
            for (const m of newRecord.skills.published_months) {
              if (typeof m === 'string') {
                publishedMonths.add(m);
              }
            }
          }
          handlers.onConfigChange?.(publishedMonths);

          if (newRecord.skills && Array.isArray(newRecord.skills.ignored_gaps)) {
            handlers.onIgnoredGapsChange?.(
              newRecord.skills.ignored_gaps.filter((g: any) => typeof g === 'string')
            );
          }
        } else if (
          newRecord &&
          typeof newRecord.id === 'string' &&
          !newRecord.id.startsWith('sys-') &&
          payload.eventType !== 'DELETE'
        ) {
          handlers.onEmployeeChange?.(mapDbToEmployee(newRecord));
        }
      }
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        console.info('[Realtime] Sottoscrizione canali unificati Gazzada & Varese attiva.');
      }
    });

  return () => {
    client.removeChannel(channel);
  };
};
