import { TestBed } from '@angular/core/testing';

import { SCHOOL_COLORS, SchoolColor } from '../models/school.model';
import { ThemeService } from '../services/theme.service';
import { SCHOOL_COLOR_TOKENS } from './school-colors';

/** Relative luminance per WCAG 2.1 specification. */
function luminance(hex: string): number {
  const clean = hex.replace('#', '');
  const channels = [0, 2, 4].map((i) => {
    const s = parseInt(clean.slice(i, i + 2), 16) / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrastRatio(fg: string, bg: string): number {
  const l1 = luminance(fg);
  const l2 = luminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

describe('School brand colours (WCAG AA contrast and ThemeService)', () => {
  const NEW_COLORS: SchoolColor[] = ['GREEN', 'TEAL', 'ORANGE', 'PLUM'];

  it('defines tokens for all 6 school colours', () => {
    for (const color of SCHOOL_COLORS) {
      expect(SCHOOL_COLOR_TOKENS[color]).toBeDefined();
    }
  });

  it('keeps at least 4.5:1 contrast for every new school colour in both light and dark themes', () => {
    for (const color of NEW_COLORS) {
      for (const mode of ['light', 'dark'] as const) {
        const t = SCHOOL_COLOR_TOKENS[color][mode];
        expect(contrastRatio('#ffffff', t.accent)).withContext(`${color} ${mode} white on accent`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio('#ffffff', t.accentDeep)).withContext(`${color} ${mode} white on accentDeep`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio('#ffffff', t.navy)).withContext(`${color} ${mode} white on navy`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(t.text, t.surface)).withContext(`${color} ${mode} text on surface`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(t.text, t.soft)).withContext(`${color} ${mode} text on soft`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('applies data-brand on html for non-BLUE colours and removes it for BLUE', () => {
    const theme = TestBed.inject(ThemeService);
    const root = document.documentElement;

    for (const color of NEW_COLORS) {
      theme.setColor(color);
      expect(root.getAttribute('data-brand')).toBe(color.toLowerCase());
    }
    theme.setColor('RED');
    expect(root.getAttribute('data-brand')).toBe('red');
    theme.setColor('BLUE');
    expect(root.getAttribute('data-brand')).toBeNull();
  });
});
