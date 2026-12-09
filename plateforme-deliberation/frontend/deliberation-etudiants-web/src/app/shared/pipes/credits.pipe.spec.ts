import { TestBed } from '@angular/core/testing';

import { I18nService } from '../../core/i18n/i18n.service';
import { CreditsPipe } from './credits.pipe';

describe('CreditsPipe', () => {
  let pipe: CreditsPipe;
  let i18n: I18nService;

  beforeEach(() => {
    localStorage.removeItem('delibero.lang');
    i18n = TestBed.inject(I18nService);
    pipe = TestBed.runInInjectionContext(() => new CreditsPipe());
  });

  afterEach(() => i18n.use('en'));

  it('formats credits with a total', () => {
    expect(pipe.transform(45, 60)).toBe('45 / 60 credits');
  });

  it('formats credits without a total', () => {
    expect(pipe.transform(45)).toBe('45 credits');
  });

  it('follows the French language', () => {
    i18n.use('fr');
    expect(pipe.transform(45, 60)).toBe('45 / 60 crédits');
  });
});
