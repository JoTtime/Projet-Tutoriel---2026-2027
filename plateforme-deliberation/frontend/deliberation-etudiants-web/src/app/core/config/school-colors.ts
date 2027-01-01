import { SchoolColor } from '../models/school.model';

export interface SchoolColorTokens {
  swatch: string;
  light: {
    navy: string;
    accent: string;
    accentDeep: string;
    surface: string;
    soft: string;
    text: string;
  };
  dark: {
    navy: string;
    accent: string;
    accentDeep: string;
    surface: string;
    soft: string;
    text: string;
  };
}

/**
 * Palette values matching delibero-tokens.css (BLUE, RED) and src/styles/school-brands.scss
 * (GREEN, TEAL, ORANGE, PLUM). Used for UI swatches and WCAG contrast checks.
 */
export const SCHOOL_COLOR_TOKENS: Record<SchoolColor, SchoolColorTokens> = {
  BLUE: {
    swatch: '#2848d0',
    light: { navy: '#1f2a78', accent: '#2848d0', accentDeep: '#1f3aa8', surface: '#ffffff', soft: '#e2e8fb', text: '#2848d0' },
    dark: { navy: '#1f2a78', accent: '#2848d0', accentDeep: '#1f3aa8', surface: '#2b2d30', soft: '#283554', text: '#8fa6f5' }
  },
  RED: {
    swatch: '#c81e1e',
    light: { navy: '#991b1b', accent: '#c81e1e', accentDeep: '#991b1b', surface: '#ffffff', soft: '#fef2f2', text: '#c81e1e' },
    dark: { navy: '#991b1b', accent: '#e03e3e', accentDeep: '#b91c1c', surface: '#2b2d30', soft: '#4a2426', text: '#f58f8f' }
  },
  GREEN: {
    swatch: '#15803d',
    light: { navy: '#14532d', accent: '#15803d', accentDeep: '#166534', surface: '#ffffff', soft: '#ecfdf3', text: '#146c35' },
    dark: { navy: '#14532d', accent: '#15803d', accentDeep: '#166534', surface: '#2b2d30', soft: '#1c3a2a', text: '#6ee7a8' }
  },
  TEAL: {
    swatch: '#0f766e',
    light: { navy: '#134e4a', accent: '#0f766e', accentDeep: '#115e59', surface: '#ffffff', soft: '#edfafa', text: '#0f6b64' },
    dark: { navy: '#134e4a', accent: '#0f766e', accentDeep: '#115e59', surface: '#2b2d30', soft: '#1a383a', text: '#67e8dc' }
  },
  ORANGE: {
    swatch: '#c2410c',
    light: { navy: '#7c2d12', accent: '#c2410c', accentDeep: '#9a3412', surface: '#ffffff', soft: '#fff3eb', text: '#b43c0b' },
    dark: { navy: '#7c2d12', accent: '#c2410c', accentDeep: '#9a3412', surface: '#2b2d30', soft: '#43281c', text: '#fda974' }
  },
  PLUM: {
    swatch: '#86198f',
    light: { navy: '#581c57', accent: '#86198f', accentDeep: '#701a75', surface: '#ffffff', soft: '#faf0fc', text: '#7e1886' },
    dark: { navy: '#581c57', accent: '#93259c', accentDeep: '#701a75', surface: '#2b2d30', soft: '#3d2142', text: '#e89df2' }
  }
};
