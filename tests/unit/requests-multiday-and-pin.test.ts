import { describe, expect, test } from 'vitest';
import {
  countRequestDays,
  detectDepartmentHourlyGap,
  expandRequestDates,
  generateMonthlySchedule,
  generateWeeklySchedule,
  getShiftHours,
  getWeekDays,
} from '../../src/engine/schedulerEngine';
import {
  mapDbToEmployee,
  mapDbToRequest,
  mapRequestToDb,
} from '../../src/services/supabaseClient';
import { INITIAL_EMPLOYEES } from '../../src/domain/mockData';
import { Shift, ShiftRequest } from '../../src/domain/types';

describe('Multi-day Requests, Persistence & PIN Session Regression Tests', () => {
  test('expandRequestDates and countRequestDays handle single day, multi-day, month boundary and inverted ranges', () => {
    expect(expandRequestDates('2027-01-10')).toEqual(['2027-01-10']);
    expect(countRequestDays('2027-01-10', '2027-01-10')).toBe(1);
    expect(expandRequestDates('2027-01-10', '2027-01-12')).toEqual([
      '2027-01-10',
      '2027-01-11',
      '2027-01-12',
    ]);
    expect(countRequestDays('2027-01-10', '2027-01-12')).toBe(3);
    // Cross-month boundary
    expect(expandRequestDates('2027-01-30', '2027-02-02')).toEqual([
      '2027-01-30',
      '2027-01-31',
      '2027-02-01',
      '2027-02-02',
    ]);
    // Inverted endDate safely falls back to single day
    expect(expandRequestDates('2027-01-15', '2027-01-10')).toEqual(['2027-01-15']);
  });

  test('mapRequestToDb / mapDbToRequest preserves multi-day leave, sick PUC, and schedule_change hours', () => {
    const leaveReq: ShiftRequest = {
      id: 'req-leave-multi',
      requesterId: 'emp-gz-1',
      locationId: 'gazzada',
      type: 'leave',
      shiftDate: '2027-01-12',
      endDate: '2027-01-14',
      reason: 'Vacanza invernale',
      status: 'pending',
      createdAt: 'Oggi',
    };
    const leaveRoundtrip = mapDbToRequest(mapRequestToDb(leaveReq));
    expect(leaveRoundtrip.type).toBe('leave');
    expect(leaveRoundtrip.shiftDate).toBe('2027-01-12');
    expect(leaveRoundtrip.endDate).toBe('2027-01-14');
    expect(leaveRoundtrip.targetShiftDate).toBeUndefined();

    const sickReq: ShiftRequest = {
      id: 'req-sick-multi',
      requesterId: 'emp-gz-2',
      locationId: 'gazzada',
      type: 'sick',
      shiftDate: '2027-01-20',
      endDate: '2027-01-22',
      protocolNumber: 'PUC 99887766',
      reason: 'Influenza',
      status: 'pending',
      createdAt: 'Oggi',
    };
    const sickRoundtrip = mapDbToRequest(mapRequestToDb(sickReq));
    expect(sickRoundtrip.type).toBe('sick');
    expect(sickRoundtrip.shiftDate).toBe('2027-01-20');
    expect(sickRoundtrip.endDate).toBe('2027-01-22');
    expect(sickRoundtrip.protocolNumber).toBe('PUC 99887766');

    const scheduleReq: ShiftRequest = {
      id: 'req-sched',
      requesterId: 'emp-gz-3',
      locationId: 'gazzada',
      type: 'schedule_change',
      shiftDate: '2027-01-15',
      requestedStartTime: '10:00',
      requestedEndTime: '18:30',
      reason: 'Visita mattutina',
      status: 'pending',
      createdAt: 'Oggi',
    };
    const schedRoundtrip = mapDbToRequest(mapRequestToDb(scheduleReq));
    expect(schedRoundtrip.type).toBe('schedule_change');
    expect(schedRoundtrip.requestedStartTime).toBe('10:00');
    expect(schedRoundtrip.requestedEndTime).toBe('18:30');
  });

  test('mapDbToEmployee strips bcrypt hash from password while keeping hasCustomPin true', () => {
    const mapped = mapDbToEmployee({
      id: 'emp-gz-1',
      name: 'Sabrina',
      location_id: 'gazzada',
      role: 'Cassa',
      skills: { Cassa: 10 },
      avatar: 'SA',
      email: 'sabrina@nicoragarden.it',
      pin: '$2a$10$abcdefghijklmnopqrstuv123456789012345678901234567890',
      has_custom_pin: true,
      is_manager: false,
      contract_hours: 40,
      is_active: true,
    });
    expect(mapped.password).toBeUndefined();
    expect(mapped.hasCustomPin).toBe(true);
  });

  test('generateWeeklySchedule applies multi-day approved leave and multi-day approved sick requests', () => {
    const requests: ShiftRequest[] = [
      {
        id: 'req-l1',
        requesterId: 'emp-gz-1',
        locationId: 'gazzada',
        type: 'leave',
        shiftDate: '2027-01-11',
        endDate: '2027-01-13',
        reason: 'Ferie famiglia',
        status: 'approved',
        createdAt: 'Oggi',
      },
      {
        id: 'req-s1',
        requesterId: 'emp-gz-2',
        locationId: 'gazzada',
        type: 'sick',
        shiftDate: '2027-01-14',
        endDate: '2027-01-15',
        protocolNumber: 'PUC 445566',
        reason: 'Febbre',
        status: 'approved',
        createdAt: 'Oggi',
      },
    ];

    const res = generateWeeklySchedule({
      locationId: 'gazzada',
      employees: INITIAL_EMPLOYEES,
      weekStartDate: '2027-01-10',
      requests,
      todayDate: '2027-01-01',
    });

    for (const d of ['2027-01-11', '2027-01-12', '2027-01-13']) {
      const sh = res.shifts.find((s) => s.employeeId === 'emp-gz-1' && s.date === d);
      expect(sh?.type).toBe('ferie');
    }

    for (const d of ['2027-01-14', '2027-01-15']) {
      const sh = res.shifts.find((s) => s.employeeId === 'emp-gz-2' && s.date === d);
      expect(sh?.type).toBe('malattia');
      expect(sh?.areaNote).toContain('PUC 445566');
    }
  });

  test('generateMonthlySchedule preserves approved swap overrides even when overwriteExisting is true', () => {
    const swapShift: Shift = {
      id: 'shift-emp-gz-1-2027-01-18',
      employeeId: 'emp-gz-1',
      locationId: 'gazzada',
      date: '2027-01-18',
      type: 'giornata',
      department: 'Fioreria',
      startTime: '08:30',
      endTime: '19:30',
      areaNote: 'Scambio turno con Eleonora',
      isManualOverride: true,
    };

    const res = generateMonthlySchedule({
      locationId: 'gazzada',
      employees: INITIAL_EMPLOYEES,
      year: 2027,
      month: 1,
      existingShifts: [swapShift],
      overwriteExisting: true,
      todayDate: '2027-01-01',
    });

    const preserved = res.shifts.find(
      (s) => s.employeeId === 'emp-gz-1' && s.date === '2027-01-18'
    );
    expect(preserved).toBeDefined();
    expect(preserved?.department).toBe('Fioreria');
    expect(preserved?.areaNote).toBe('Scambio turno con Eleonora');
  });

  test('continuato full slots (09:00-17:30, 10:00-18:30, 11:00-19:00) do not trigger false "scoperto tutto il giorno" gaps and count 8h', () => {
    const weekDays = getWeekDays('2026-12-20');
    const tuesday = weekDays.find((d) => d.dateStr === '2026-12-22')!;
    const lauraShift: Shift = {
      id: 'shift-emp-gz-8-2026-12-22',
      employeeId: 'emp-gz-8',
      locationId: 'gazzada',
      date: '2026-12-22',
      type: 'giornata',
      department: 'Cassa',
      startTime: '09:00',
      endTime: '17:30',
    };

    const gap = detectDepartmentHourlyGap(
      '2026-12-22',
      tuesday,
      'Cassa',
      [lauraShift],
      'standard',
      'gazzada',
      INITIAL_EMPLOYEES
    );
    expect(gap).toBeNull();
    expect(getShiftHours(lauraShift, 'standard')).toBe(8);

    // Partial custom shift (10:00-16:00) is partial, NEVER "critical / scoperto tutto il giorno"
    const shortShift: Shift = {
      ...lauraShift,
      startTime: '10:00',
      endTime: '16:00',
      isCustomHours: true,
    };
    const partialGap = detectDepartmentHourlyGap(
      '2026-12-22',
      tuesday,
      'Cassa',
      [shortShift],
      'standard',
      'gazzada',
      INITIAL_EMPLOYEES
    );
    expect(partialGap?.severity).toBe('partial');
    expect(partialGap?.hoursDescription).not.toContain('tutto il giorno');
  });

  test('continuato schedule generation staggers daily shifts to cover both 08:30 opening and 19:30 closing with zero false alerts', () => {
    const res = generateWeeklySchedule({
      locationId: 'gazzada',
      employees: INITIAL_EMPLOYEES,
      weekStartDate: '2027-01-10',
      mode: 'continuato',
      todayDate: '2027-01-01',
    });

    const weekDays = getWeekDays('2027-01-10');
    for (const day of weekDays) {
      const working = res.shifts.filter(
        (s) => s.date === day.dateStr && s.type !== 'riposo' && s.type !== 'ferie' && s.type !== 'malattia'
      );
      expect(working.some((s) => s.startTime === '08:30')).toBe(true);
      expect(working.some((s) => s.endTime === '19:30')).toBe(true);

      // Zero false coverage alerts on all Gazzada departments
      for (const dept of ['Cassa', 'Fioreria', 'Emporio', 'Serra Calda', 'Serra Fredda'] as const) {
        const gap = detectDepartmentHourlyGap(day.dateStr, day, dept, res.shifts, 'standard', 'gazzada', INITIAL_EMPLOYEES);
        expect(gap).toBeNull();
      }
    }
  });

  test('mapDbToEmployee restores Gazzada Emporio score for Denis when DB row only has legacy Decor key', () => {
    const mapped = mapDbToEmployee({
      id: 'emp-gz-7',
      name: 'Denis',
      location_id: 'gazzada',
      role: 'Decor',
      skills: { Cassa: 3, Fioreria: 2, Decor: 4, 'Serra Calda': 7, 'Serra Fredda': 9 },
      avatar: 'DE',
      email: 'denis@nicoragarden.it',
      is_active: true,
    });
    expect(mapped.skills.Emporio).toBe(9);
  });
});
