import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  TUTORIAL_CHAPTERS,
  getChaptersForRole,
  getTutorialVideoUrl,
  resolveChapterIndexForTab,
} from '../../src/domain/tutorialCatalog';

describe('tutorialCatalog & adaptive video tutorials', () => {
  it('exposes 2 chapters for staff and 2 chapters for admin', () => {
    const staff = getChaptersForRole('staff');
    const admin = getChaptersForRole('admin');
    expect(staff.map((c) => c.id)).toEqual(['staff-1', 'staff-2']);
    expect(admin.map((c) => c.id)).toEqual(['admin-1', 'admin-2']);
  });

  it('routes desktop and mobile viewports to separate video URLs', () => {
    expect(getTutorialVideoUrl('staff-1', false)).toBe('/tutorials/staff-1-mobile.mp4');
    expect(getTutorialVideoUrl('staff-1', true)).toBe('/tutorials/staff-1-desktop.mp4');
    expect(getTutorialVideoUrl('admin-2', false)).toBe('/tutorials/admin-2-mobile.mp4');
    expect(getTutorialVideoUrl('admin-2', true)).toBe('/tutorials/admin-2-desktop.mp4');
  });

  it('resolves contextual tab help to the matching video chapter', () => {
    expect(resolveChapterIndexForTab('staff', 'today')).toBe(0);
    expect(resolveChapterIndexForTab('staff', 'my-shifts')).toBe(0);
    expect(resolveChapterIndexForTab('staff', 'planner')).toBe(0);
    expect(resolveChapterIndexForTab('staff', 'requests')).toBe(1);

    expect(resolveChapterIndexForTab('admin', 'today')).toBe(0);
    expect(resolveChapterIndexForTab('admin', 'planner')).toBe(0);
    expect(resolveChapterIndexForTab('admin', 'requests')).toBe(1);
    expect(resolveChapterIndexForTab('admin', 'personnel')).toBe(1);
    expect(resolveChapterIndexForTab('admin', null)).toBe(0);
  });

  it('ships all 8 valid MP4 files (mobile + desktop) in public/tutorials/', () => {
    const tutorialsDir = path.resolve(process.cwd(), 'public', 'tutorials');
    for (const ch of TUTORIAL_CHAPTERS) {
      for (const variant of ['mobile', 'desktop'] as const) {
        const filePath = path.join(tutorialsDir, `${ch.id}-${variant}.mp4`);
        expect(fs.existsSync(filePath), `Missing ${filePath}`).toBe(true);
        const stat = fs.statSync(filePath);
        expect(stat.size, `${filePath} too small`).toBeGreaterThan(100_000);
      }
    }
  });
});
