import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { Employee, LocationId, Shift, ShiftRequest } from '../domain/types';
import { normalizePin } from '../domain/pin';
import { INITIAL_EMPLOYEES } from '../domain/mockData';
import { normalizeDepartment } from '../domain/rules';

const isTestEnv =
  (typeof import.meta !== 'undefined' && import.meta.env?.MODE === 'test') ||
  Boolean((globalThis as any).process?.env?.VITEST);

const defaultSupabaseUrl = 'https://orxvvlgaguekvdnhqqft.supabase.co';
const defaultAnonKey =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9yeHZ2bGdhZ3Vla3ZkbmhxcWZ0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODk5MDM1NDQsImV4cCI6MjEwNTQ3OTU0NH0.m2RLp51PV_-v3T3zgmsZmMyh7ecy_8K_CUIptsyAReQ';

const supabaseUrl = isTestEnv
  ? import.meta.env.VITE_SUPABASE_URL?.trim()
  : (import.meta.env.VITE_SUPABASE_URL || defaultSupabaseUrl)?.trim();
const supabaseAnonKey = isTestEnv
  ? import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()
  : (import.meta.env.VITE_SUPABASE_ANON_KEY || defaultAnonKey)?.trim();

// Verifica che le credenziali siano effettivamente presenti e non placeholder
export const isSupabaseConfigured: boolean = Boolean(
  supabaseUrl &&
  supabaseAnonKey &&
  supabaseUrl.startsWith('https://') &&
  !supabaseUrl.includes('your-project-id')
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!)
  : null;

// ==========================================
// MAPPER DB <-> DOMAIN MODEL
// ==========================================

export function mapDbToEmployee(row: any): Employee {
  const locId = row.location_id as LocationId;
  const normalizedRole = normalizeDepartment(row.role, locId) || row.role;
  const rawPin = typeof row.pin === 'string' ? row.pin.trim() : undefined;
  const isBcryptHash = Boolean(rawPin && /^\$2[aby]\$/.test(rawPin));
  const hasCustom =
    typeof row.has_custom_pin === 'boolean'
      ? row.has_custom_pin
      : isBcryptHash || Boolean(rawPin && rawPin !== '1234' && rawPin !== '123' && rawPin !== 'admin');

  const rawSkills = row.skills && typeof row.skills === 'object' ? { ...row.skills } : null;
  const fallbackSkills = { Cassa: 5, Fioreria: 5, Decor: 5, Emporio: 5, 'Serra Calda': 5, 'Serra Fredda': 5 };
  const resolvedSkills: Record<string, number> = rawSkills && Object.keys(rawSkills).length > 0 ? rawSkills : fallbackSkills;

  // Normalizzazione Gazzada: se il DB ha ancora la vecchia chiave 'Area Tecnica' o non ha 'Emporio',
  // allinea 'Emporio' senza lasciare buchi a 0/1 su collaboratori storici (es. Denis 9, Ivano 10, Daniela 5)
  if (locId === 'gazzada' && resolvedSkills.Emporio === undefined) {
    if (typeof resolvedSkills['Area Tecnica'] === 'number') {
      resolvedSkills.Emporio = resolvedSkills['Area Tecnica'];
    } else {
      const seedEmp = INITIAL_EMPLOYEES.find((e) => e.id === row.id);
      if (seedEmp?.skills?.Emporio !== undefined) {
        resolvedSkills.Emporio = seedEmp.skills.Emporio;
      }
    }
  }

  return {
    id: row.id,
    name: row.name,
    locationId: locId,
    role: normalizedRole,
    skills: resolvedSkills,
    avatar: row.avatar || row.name.slice(0, 2).toUpperCase(),
    email: row.email,
    phone: row.phone || undefined,
    password: rawPin && !isBcryptHash ? normalizePin(rawPin) : undefined,
    hasCustomPin: hasCustom,
    isManager: Boolean(row.is_manager),
    isOwner: Boolean(row.is_owner) || row.id === 'emp-gz-4' || row.email === 'vittore@nicora.eu' || row.email === 'vittore@nicoragarden.it',
    contractHours: (row.id === 'emp-gz-4' || row.email === 'vittore@nicora.eu' || row.email === 'vittore@nicoragarden.it') ? 0 : (row.contract_hours || 40),
    isActive: row.is_active !== false,
  };
}

export function mapEmployeeToDb(emp: Employee) {
  const payload: Record<string, any> = {
    id: emp.id,
    name: emp.name,
    location_id: emp.locationId,
    role: emp.role,
    skills: emp.skills,
    avatar: emp.avatar,
    email: emp.email,
    phone: emp.phone || null,
    is_manager: Boolean(emp.isManager),
    // is_owner non è una colonna del DB: il ruolo titolare è derivato da id/email in mapDbToEmployee
    contract_hours: emp.contractHours || 40,
    is_active: emp.isActive !== false,
    updated_at: new Date().toISOString(),
  };

  // Includiamo 'pin' SOLO se è stato esplicitamente valorizzato, per evitare di sovrascrivere
  // a '1234' i PIN personalizzati sul database quando si modificano ore o competenze!
  if (emp.password && emp.password.trim() !== '') {
    payload.pin = emp.password.trim();
  }

  return payload;
}

export function mapDbToShift(row: any): Shift {
  const locId = row.location_id as LocationId;
  const normalizedDept = normalizeDepartment(row.department, locId) || row.department;
  return {
    id: row.id,
    employeeId: row.employee_id,
    locationId: locId,
    date: row.date,
    type: row.type,
    department: normalizedDept || undefined,
    startTime: row.start_time || undefined,
    endTime: row.end_time || undefined,
    areaNote: row.area_note || undefined,
    isManualOverride: Boolean(row.is_manual_override),
  };
}

export function mapShiftToDb(shift: Shift) {
  return {
    id: `shift-${shift.employeeId}-${shift.date}`,
    employee_id: shift.employeeId,
    location_id: shift.locationId,
    date: shift.date,
    type: shift.type,
    department: shift.department || null,
    start_time: shift.startTime || null,
    end_time: shift.endTime || null,
    area_note: shift.areaNote || null,
    is_manual_override: Boolean(shift.isManualOverride),
    updated_at: new Date().toISOString(),
  };
}

export function mapDbToRequest(row: any): ShiftRequest {
  let status = row.status;
  let rawNote: string = row.manager_note || '';
  let colleagueNote: string | undefined = undefined;
  let swapMeta: {
    rDept?: any;
    rStart?: string;
    rEnd?: string;
    tDept?: any;
    tStart?: string;
    tEnd?: string;
  } = {};
  let scheduleMeta: {
    start?: string;
    end?: string;
  } = {};
  let extractedPuc: string | undefined = undefined;

  // Estrai metadati scambio se presenti
  const metaMatch = rawNote.match(/\[META_SCAMBIO:(\{.*?\})\]/);
  if (metaMatch) {
    try {
      swapMeta = JSON.parse(metaMatch[1]);
    } catch {
      // ignora errori di parsing
    }
    rawNote = rawNote.replace(metaMatch[0], '').trim();
  }

  // Estrai metadati variazione orario se presenti
  const orarioMatch = rawNote.match(/\[META_ORARIO:(\{.*?\})\]/);
  if (orarioMatch) {
    try {
      scheduleMeta = JSON.parse(orarioMatch[1]);
    } catch {
      // ignora errori di parsing
    }
    rawNote = rawNote.replace(orarioMatch[0], '').trim();
  }

  // Estrai numero protocollo INPS / PUC se codificato in manager_note
  const pucMatch = rawNote.match(/\[META_PUC:(.*?)\]/);
  if (pucMatch) {
    extractedPuc = pucMatch[1].trim() || undefined;
    rawNote = rawNote.replace(pucMatch[0], '').trim();
  }

  // Estrai nota del collega se presente
  const collMatch = rawNote.match(/\[NOTA_COLLEGA:(.*?)\]/);
  if (collMatch) {
    colleagueNote = collMatch[1].trim() || undefined;
    rawNote = rawNote.replace(collMatch[0], '').trim();
  }

  // Compatibilità per DB con vincolo status limitato: estrai stato collega da manager_note se presente
  if (rawNote.includes('[STATO_COLLEGA:pending]') && status === 'pending') {
    status = 'pending_colleague';
    rawNote = rawNote.replace('[STATO_COLLEGA:pending]', '').trim();
  } else if (rawNote.includes('[STATO_COLLEGA:rejected]')) {
    status = 'rejected_colleague';
    rawNote = rawNote.replace('[STATO_COLLEGA:rejected]', '').trim();
  }

  // Ripristina il sottotipo ('sick' o 'schedule_change') se codificato in manager_note
  let reqType: ShiftRequest['type'] = row.type;
  const subtypeMatch = rawNote.match(/\[SUBTYPE:(sick|schedule_change)\]/);
  if (subtypeMatch) {
    reqType = subtypeMatch[1] as 'sick' | 'schedule_change';
    rawNote = rawNote.replace(subtypeMatch[0], '').trim();
  }

  const managerNote = rawNote || undefined;
  const isRangeAbsence = reqType === 'leave' || reqType === 'sick';

  return {
    id: row.id,
    requesterId: row.requester_id,
    locationId: row.location_id as LocationId,
    type: reqType,
    targetEmployeeId: row.target_employee_id || undefined,
    shiftDate: row.shift_date,
    endDate: isRangeAbsence && row.target_shift_date ? row.target_shift_date : undefined,
    targetShiftDate: !isRangeAbsence && row.target_shift_date ? row.target_shift_date : undefined,
    requesterDepartment: swapMeta.rDept || undefined,
    requesterStartTime: swapMeta.rStart || undefined,
    requesterEndTime: swapMeta.rEnd || undefined,
    targetDepartment: swapMeta.tDept || undefined,
    targetStartTime: swapMeta.tStart || undefined,
    targetEndTime: swapMeta.tEnd || undefined,
    requestedStartTime: scheduleMeta.start || row.requested_start_time || undefined,
    requestedEndTime: scheduleMeta.end || row.requested_end_time || undefined,
    protocolNumber: extractedPuc || row.protocol_number || undefined,
    reason: row.reason,
    status: status,
    createdAt: row.created_at ? new Date(row.created_at).toLocaleDateString('it-IT') : 'Oggi',
    managerNote: managerNote,
    colleagueNote: colleagueNote,
  };
}

export function mapRequestToDb(req: ShiftRequest) {
  let dbStatus = req.status;
  const noteParts: string[] = [];

  if (req.managerNote) {
    noteParts.push(req.managerNote.trim());
  }

  // Preserva il sottotipo in manager_note per 'sick' e 'schedule_change'
  // dato che la colonna DB 'type' accetta unicamente 'swap' o 'leave'
  if (req.type === 'sick' || req.type === 'schedule_change') {
    const subtypeTag = `[SUBTYPE:${req.type}]`;
    if (!noteParts.some((p) => p.includes(subtypeTag))) {
      noteParts.push(subtypeTag);
    }
  }

  // Preserva gli orari richiesti per la variazione orario (nessuna colonna dedicata su DB)
  if (req.type === 'schedule_change' && (req.requestedStartTime || req.requestedEndTime)) {
    const orarioJson = JSON.stringify({
      start: req.requestedStartTime,
      end: req.requestedEndTime,
    });
    noteParts.push(`[META_ORARIO:${orarioJson}]`);
  }

  // Preserva il numero protocollo INPS / PUC per la malattia
  if (req.type === 'sick' && req.protocolNumber && req.protocolNumber.trim()) {
    const safePuc = req.protocolNumber.trim().replace(/[[\]]/g, '');
    if (safePuc) {
      noteParts.push(`[META_PUC:${safePuc}]`);
    }
  }

  if (req.colleagueNote) {
    noteParts.push(`[NOTA_COLLEGA:${req.colleagueNote.trim()}]`);
  }

  if (
    req.requesterDepartment ||
    req.requesterStartTime ||
    req.requesterEndTime ||
    req.targetDepartment ||
    req.targetStartTime ||
    req.targetEndTime
  ) {
    const metaJson = JSON.stringify({
      rDept: req.requesterDepartment,
      rStart: req.requesterStartTime,
      rEnd: req.requesterEndTime,
      tDept: req.targetDepartment,
      tStart: req.targetStartTime,
      tEnd: req.targetEndTime,
    });
    noteParts.push(`[META_SCAMBIO:${metaJson}]`);
  }

  // Se lo stato è in attesa del collega o rifiutato dal collega, mappa su pending/rejected con tag note di sicurezza
  if (req.status === 'pending_colleague') {
    dbStatus = 'pending';
    noteParts.push('[STATO_COLLEGA:pending]');
  } else if (req.status === 'rejected_colleague') {
    dbStatus = 'rejected';
    noteParts.push('[STATO_COLLEGA:rejected]');
  }

  // Per compatibilità con vincolo CHECK (type IN ('swap', 'leave')) sul DB
  const dbType = req.type === 'swap' ? 'swap' : 'leave';
  const dbTargetDate =
    req.type === 'swap'
      ? req.targetShiftDate || null
      : (req.type === 'leave' || req.type === 'sick') && req.endDate && req.endDate > req.shiftDate
      ? req.endDate
      : null;

  return {
    id: req.id,
    requester_id: req.requesterId,
    location_id: req.locationId,
    type: dbType,
    target_employee_id: req.targetEmployeeId || null,
    shift_date: req.shiftDate,
    target_shift_date: dbTargetDate,
    reason: req.reason,
    status: dbStatus,
    manager_note: noteParts.join(' ').trim() || null,
  };
}

export function getStoredManagerToken(): string | undefined {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem('nicora_v4_session');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.managerToken === 'string' && parsed.managerToken.trim() !== '') {
          return parsed.managerToken;
        }
      }
    }
  } catch {
    // ignore
  }
  return undefined;
}

export function getStoredEmployeeToken(): string | undefined {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem('nicora_v4_session');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.employeeToken === 'string' && parsed.employeeToken.trim() !== '') {
          return parsed.employeeToken;
        }
      }
    }
  } catch {
    // ignore
  }
  return undefined;
}

export function getStoredSessionToken(): string | undefined {
  return getStoredManagerToken() || getStoredEmployeeToken();
}

export function isFallbackManagerToken(token?: string): boolean {
  if (!token) return false;
  return token.startsWith('local-fallback-mgr-') || token === 'local-offline-manager-token';
}

export function isMissingRpcError(error: any): boolean {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '');
  return code === '42883' || code === 'PGRST202' || msg.includes('Could not find the function');
}

/**
 * Ritira la pubblicazione di un mese da Supabase Cloud (sys-app-config).
 */
export const unpublishCloudMonth = async (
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

    const updated = currentMonths.filter((m) => m !== monthKey);
    const nextSkills = { ...currentSkills, published_months: updated };

    const { data: rpcRes, error: rpcErr } = await supabase.rpc('manager_update_app_config', {
      p_token: token,
      p_skills: nextSkills,
    });
    if (!rpcErr && rpcRes) {
      if ((rpcRes as any).success) return { success: true };
      return { success: false, error: (rpcRes as any).error || 'Sessione Direzione non autorizzata' };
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
    console.error('[Supabase] Errore ritiro pubblicazione mese su cloud:', err);
    return { success: false, error: err.message || 'Errore ritiro pubblicazione cloud' };
  }
};

/**
 * Ritira la pubblicazione di tutti i mesi per una sede da Supabase Cloud (sys-app-config).
 */
export const unpublishCloudLocation = async (
  locationId: LocationId
): Promise<{ success: boolean; error?: string }> => {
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

    const updated = currentMonths.filter((m) => !m.startsWith(`${locationId}_`));
    const nextSkills = { ...currentSkills, published_months: updated };

    const { data: rpcRes, error: rpcErr } = await supabase.rpc('manager_update_app_config', {
      p_token: token,
      p_skills: nextSkills,
    });
    if (!rpcErr && rpcRes) {
      if ((rpcRes as any).success) return { success: true };
      return { success: false, error: (rpcRes as any).error || 'Sessione Direzione non autorizzata' };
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
    console.error('[Supabase] Errore ritiro pubblicazione sede su cloud:', err);
    return { success: false, error: err.message || 'Errore ritiro pubblicazione cloud' };
  }
};

