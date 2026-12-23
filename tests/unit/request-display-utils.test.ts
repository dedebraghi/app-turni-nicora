import { describe, expect, test } from 'vitest';
import {
  formatItalianDateWithWeekday,
  formatRequestPeriodSummary,
  getRequestStatusMeta,
  getRequestTypeMeta,
  partitionRequests,
} from '../../src/components/staff/requestDisplayUtils';
import { ShiftRequest } from '../../src/domain/types';

const makeReq = (overrides: Partial<ShiftRequest>): ShiftRequest => ({
  id: 'req-1',
  requesterId: 'emp-1',
  locationId: 'gazzada',
  type: 'leave',
  shiftDate: '2026-12-25',
  reason: 'Prova',
  status: 'pending',
  createdAt: 'Oggi',
  ...overrides,
});

describe('requestDisplayUtils', () => {
  test('formatItalianDateWithWeekday formats valid YYYY-MM-DD in local Italian without UTC shift', () => {
    expect(formatItalianDateWithWeekday('2026-12-25')).toBe('Ven 25 Dic 2026');
    expect(formatItalianDateWithWeekday('2027-01-01')).toBe('Ven 1 Gen 2027');
    expect(formatItalianDateWithWeekday('2026-12-28')).toBe('Lun 28 Dic 2026');
    expect(formatItalianDateWithWeekday('')).toBe('');
    expect(formatItalianDateWithWeekday('non-una-data')).toBe('non-una-data');
  });

  test('formatRequestPeriodSummary handles single day, same-year range, and cross-year range', () => {
    expect(formatRequestPeriodSummary('2026-12-25')).toEqual({
      label: 'Ven 25 Dic 2026',
      daysCount: 1,
      isMultiDay: false,
    });

    expect(formatRequestPeriodSummary('2026-12-25', '2026-12-25')).toEqual({
      label: 'Ven 25 Dic 2026',
      daysCount: 1,
      isMultiDay: false,
    });

    expect(formatRequestPeriodSummary('2026-12-25', '2026-12-28')).toEqual({
      label: 'Ven 25 Dic → Lun 28 Dic 2026',
      daysCount: 4,
      isMultiDay: true,
    });

    expect(formatRequestPeriodSummary('2026-12-30', '2027-01-02')).toEqual({
      label: 'Mer 30 Dic 2026 → Sab 2 Gen 2027',
      daysCount: 4,
      isMultiDay: true,
    });
  });

  test('partitionRequests prioritizes pending before pending_colleague and keeps relative order', () => {
    const requests: ShiftRequest[] = [
      makeReq({ id: 'r1', status: 'approved' }),
      makeReq({ id: 'r2', status: 'pending_colleague', type: 'swap' }),
      makeReq({ id: 'r3', status: 'pending' }),
      makeReq({ id: 'r4', status: 'rejected' }),
      makeReq({ id: 'r5', status: 'pending', type: 'sick' }),
      makeReq({ id: 'r6', status: 'rejected_colleague', type: 'swap' }),
      makeReq({ id: 'r7', status: 'pending_colleague', type: 'swap' }),
    ];

    const result = partitionRequests(requests);
    expect(result.active.map((r) => r.id)).toEqual(['r3', 'r5', 'r2', 'r7']);
    expect(result.history.map((r) => r.id)).toEqual(['r1', 'r4', 'r6']);
  });

  test('getRequestTypeMeta returns botanical metadata for every request type', () => {
    expect(getRequestTypeMeta('leave').shortLabel).toBe('Ferie');
    expect(getRequestTypeMeta('leave').leftBorderClass).toBe('border-l-nicora-teal');
    expect(getRequestTypeMeta('sick').label).toBe('Malattia');
    expect(getRequestTypeMeta('sick').leftBorderClass).toBe('border-l-rose-600');
    expect(getRequestTypeMeta('swap').label).toBe('Scambio Turno');
    expect(getRequestTypeMeta('swap').leftBorderClass).toBe('border-l-nicora-orange');
    expect(getRequestTypeMeta('schedule_change').shortLabel).toBe('Orario');
    expect(getRequestTypeMeta('schedule_change').leftBorderClass).toBe('border-l-amber-600');
  });

  test('getRequestStatusMeta maps all statuses cleanly', () => {
    expect(getRequestStatusMeta(makeReq({ status: 'approved' }))).toMatchObject({
      label: 'Approvata',
      kind: 'approved',
    });
    expect(getRequestStatusMeta(makeReq({ status: 'rejected' }))).toMatchObject({
      label: 'Rifiutata',
      kind: 'rejected',
    });
    expect(
      getRequestStatusMeta(makeReq({ status: 'rejected_colleague', type: 'swap' }))
    ).toMatchObject({
      label: 'Rifiutata collega',
      kind: 'rejected',
    });
    expect(
      getRequestStatusMeta(makeReq({ status: 'pending_colleague', type: 'swap' }), 'Marco')
    ).toMatchObject({
      label: 'Attesa Marco',
      kind: 'colleague',
    });
    expect(
      getRequestStatusMeta(makeReq({ status: 'pending_colleague', type: 'swap' }))
    ).toMatchObject({
      label: 'Attesa collega',
      kind: 'colleague',
    });
    expect(getRequestStatusMeta(makeReq({ status: 'pending', type: 'swap' }))).toMatchObject({
      label: 'Pronto · Ok collega',
      kind: 'pending',
    });
    expect(getRequestStatusMeta(makeReq({ status: 'pending', type: 'leave' }))).toMatchObject({
      label: 'In attesa',
      kind: 'pending',
    });
  });
});
