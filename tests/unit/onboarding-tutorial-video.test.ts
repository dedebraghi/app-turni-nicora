import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  formatTimestamp,
  getGuideForRole,
  getTutorialVideoUrl,
  resolveActiveChapterIndex,
  resolveChapterIndexForTab,
  resolveStartTimeForTab,
} from '../../src/domain/tutorialCatalog';

describe('tutorialCatalog & unified adaptive video tutorials', () => {
  it('provides unified guides with monotonically increasing chapter timestamps for staff and admin', () => {
    for (const role of ['staff', 'admin'] as const) {
      const guide = getGuideForRole(role);
      expect(guide.chapters.length).toBeGreaterThanOrEqual(4);
      expect(guide.chapters[0].startSec).toBe(0);
      for (let i = 1; i < guide.chapters.length; i++) {
        expect(guide.chapters[i].startSec).toBeGreaterThan(guide.chapters[i - 1].startSec);
      }
    }
  });

  it('routes desktop and mobile viewports to the unified role video URL', () => {
    expect(getTutorialVideoUrl('staff', false)).toBe('/tutorials/staff-mobile.mp4');
    expect(getTutorialVideoUrl('staff', true)).toBe('/tutorials/staff-desktop.mp4');
    expect(getTutorialVideoUrl('admin', false)).toBe('/tutorials/admin-mobile.mp4');
    expect(getTutorialVideoUrl('admin', true)).toBe('/tutorials/admin-desktop.mp4');
  });

  it('jumps to the exact section timestamp when opened from contextual ? help and starts at 0 for full tour', () => {
    expect(resolveStartTimeForTab('staff', null)).toBe(0);
    expect(resolveStartTimeForTab('staff', 'today')).toBeGreaterThan(20);
    expect(resolveStartTimeForTab('staff', 'my-shifts')).toBeGreaterThan(
      resolveStartTimeForTab('staff', 'today')
    );
    expect(resolveStartTimeForTab('staff', 'planner')).toBeGreaterThan(
      resolveStartTimeForTab('staff', 'my-shifts')
    );
    expect(resolveStartTimeForTab('staff', 'requests')).toBeGreaterThan(
      resolveStartTimeForTab('staff', 'planner')
    );

    expect(resolveStartTimeForTab('admin', null)).toBe(0);
    expect(resolveStartTimeForTab('admin', 'planner')).toBeGreaterThan(0);
    expect(resolveStartTimeForTab('admin', 'requests')).toBeGreaterThan(
      resolveStartTimeForTab('admin', 'planner')
    );
    expect(resolveStartTimeForTab('admin', 'personnel')).toBeGreaterThan(
      resolveStartTimeForTab('admin', 'requests')
    );
    expect(resolveChapterIndexForTab('admin', 'personnel')).toBe(3);
  });

  it('tracks active chapter index during playback and formats timestamps cleanly', () => {
    expect(resolveActiveChapterIndex('staff', 0)).toBe(0);
    expect(resolveActiveChapterIndex('staff', 10)).toBe(1);
    expect(resolveActiveChapterIndex('staff', 45)).toBe(3);
    expect(resolveActiveChapterIndex('staff', 95)).toBe(5);
    expect(resolveActiveChapterIndex('admin', 120)).toBe(3);

    expect(formatTimestamp(0)).toBe('0:00');
    expect(formatTimestamp(67.6)).toBe('1:07');
    expect(formatTimestamp(115.8)).toBe('1:55');
  });

  it('ships all 4 unified MP4 files (staff/admin x mobile/desktop) in public/tutorials/', () => {
    const tutorialsDir = path.resolve(process.cwd(), 'public', 'tutorials');
    for (const role of ['staff', 'admin'] as const) {
      for (const variant of ['mobile', 'desktop'] as const) {
        const filePath = path.join(tutorialsDir, `${role}-${variant}.mp4`);
        expect(fs.existsSync(filePath), `Missing ${filePath}`).toBe(true);
        const stat = fs.statSync(filePath);
        expect(stat.size, `${filePath} too small`).toBeGreaterThan(1_000_000);
      }
    }
  });
});
