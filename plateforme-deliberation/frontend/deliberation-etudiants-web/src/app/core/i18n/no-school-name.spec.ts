import en from './en.json';
import fr from './fr.json';

/**
 * PB-64: Schools exist only as data. Every key must exist in both languages, and no hardcoded school name
 * may appear in either translation file.
 */
describe('i18n dictionaries (PB-64)', () => {
  const FORBIDDEN = /\bSJ[IM]\b|saint ?jean|both schools|two schools|les deux écoles|school of management/i;

  it('have the exact same keys in English and French', () => {
    const enKeys = Object.keys(en).sort();
    const frKeys = Object.keys(fr).sort();
    expect(enKeys).toEqual(frKeys);
  });

  it('contain no hardcoded school names in English or French', () => {
    const offenders: string[] = [];
    for (const [lang, dict] of [['en', en], ['fr', fr]] as const) {
      for (const [key, value] of Object.entries(dict)) {
        if (FORBIDDEN.test(value)) {
          offenders.push(`${lang}.${key}: ${value}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
