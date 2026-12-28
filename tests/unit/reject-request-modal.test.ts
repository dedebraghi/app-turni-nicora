import { describe, expect, it } from 'vitest';
import {
  DEFAULT_REJECTION_NOTE,
  QUICK_REJECTION_NOTES,
  normalizeRejectionNote,
} from '../../src/components/staff/RejectRequestModal';

describe('RejectRequestModal note normalization', () => {
  it('returns the trimmed custom note when provided', () => {
    expect(normalizeRejectionNote('  Cassa scoperta nel weekend  ')).toBe(
      'Cassa scoperta nel weekend'
    );
  });

  it('falls back to the default Italian note when blank or whitespace', () => {
    expect(normalizeRejectionNote('')).toBe(DEFAULT_REJECTION_NOTE);
    expect(normalizeRejectionNote('   \n\t  ')).toBe(DEFAULT_REJECTION_NOTE);
  });

  it('provides concise quick-pick rejection presets', () => {
    expect(QUICK_REJECTION_NOTES.length).toBeGreaterThanOrEqual(3);
    for (const preset of QUICK_REJECTION_NOTES) {
      expect(preset.trim().length).toBeGreaterThan(10);
    }
  });
});
