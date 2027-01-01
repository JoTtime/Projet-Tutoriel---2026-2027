import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable, catchError, map, of, switchMap } from 'rxjs';

import { SchoolApi } from '../../../core/api/school.api';
import { SCHOOL_COLOR_TOKENS } from '../../../core/config/school-colors';
import { fold } from '../../../core/i18n/fold';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/t.pipe';
import { SCHOOL_COLORS, SchoolColor, SchoolDraft, SchoolInfo } from '../../../core/models/school.model';
import { SchoolContextService } from '../../../core/services/school-context.service';
import { ThemeService } from '../../../core/services/theme.service';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';
import { SelectComponent, SelectOption } from '../../../shared/components/select/select.component';
import { PortalDirective } from '../../../shared/directives/portal.directive';

const CODE_PATTERN = /^[A-Z0-9][A-Z0-9-]{1,9}$/;
const DOMAIN_PATTERN = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const ALLOWED_LOGO_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_LOGO_DIM = 256;
const MAX_LOGO_BYTES = 200 * 1024;

type LogoAction = 'keep' | 'upload' | 'delete';

/**
 * Schools configuration page (PB-64): list, view, create (empty or copied from another school),
 * edit settings, colour, logo and contacts, and activate or deactivate schools.
 */
@Component({
  selector: 'app-schools',
  imports: [FormsModule, RouterLink, IconComponent, PageHeaderComponent, SelectComponent, PortalDirective, TranslatePipe],
  templateUrl: './schools.component.html',
  styleUrls: ['../users/users.component.scss', '../roles/roles.component.scss', './schools.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'onEscape()' }
})
export class SchoolsComponent {
  private readonly api = inject(SchoolApi);
  private readonly schoolContext = inject(SchoolContextService);
  private readonly theme = inject(ThemeService);
  private readonly document = inject(DOCUMENT);
  readonly i18n = inject(I18nService);

  private readonly nameField = viewChild<ElementRef<HTMLInputElement>>('nameField');
  private readonly panelTitle = viewChild<ElementRef<HTMLElement>>('panelTitle');
  private readonly logoInput = viewChild<ElementRef<HTMLInputElement>>('logoInput');

  readonly colors = SCHOOL_COLORS;
  readonly colorTokens = SCHOOL_COLOR_TOKENS;

  readonly schools = signal<SchoolInfo[] | null>(null);
  readonly loadFailed = signal(false);
  readonly search = signal('');
  readonly pageIndex = signal(0);
  readonly pageSize = signal(10);
  readonly pageSizeOptions: SelectOption[] = [
    { value: '10', label: '10' },
    { value: '25', label: '25' },
    { value: '50', label: '50' },
    { value: '100', label: '100' }
  ];

  readonly stats = computed(() => {
    const list = this.schools() ?? [];
    const active = list.filter((s) => s.active).length;
    return {
      total: list.length,
      active,
      inactive: list.length - active,
      programmes: list.reduce((sum, s) => sum + s.programmes, 0),
      cohorts: list.reduce((sum, s) => sum + s.cohorts, 0),
      exclusiveUsers: list.reduce((sum, s) => sum + s.exclusiveUsers, 0)
    };
  });

  readonly copySourceOptions = computed<SelectOption[]>(() =>
    (this.schools() ?? []).map((s) => ({
      value: String(s.id),
      label: s.label,
      badge: s.code,
      hint: this.i18n.t('schools.counts', { programmes: s.programmes, cohorts: s.cohorts })
    }))
  );

  readonly rows = computed(() => {
    const wanted = fold(this.search());
    const list = this.schools() ?? [];
    if (!wanted) {
      return list;
    }
    return list.filter(
      (s) =>
        fold(s.label).includes(wanted) ||
        fold(s.code).includes(wanted) ||
        (s.emailDomain ? fold(s.emailDomain).includes(wanted) : false) ||
        (s.email ? fold(s.email).includes(wanted) : false)
    );
  });

  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.rows().length / this.pageSize())));
  readonly safePage = computed(() => Math.min(this.pageIndex(), this.totalPages() - 1));
  readonly pagedRows = computed(() => {
    const start = this.safePage() * this.pageSize();
    return this.rows().slice(start, start + this.pageSize());
  });
  readonly rangeFrom = computed(() => (this.rows().length === 0 ? 0 : this.safePage() * this.pageSize() + 1));
  readonly rangeTo = computed(() => Math.min(this.rows().length, (this.safePage() + 1) * this.pageSize()));

  // ---- side panel: view or form
  readonly panel = signal<'view' | 'form' | null>(null);
  readonly current = signal<SchoolInfo | null>(null);

  // form fields
  readonly name = signal('');
  readonly code = signal('');
  readonly codeTouched = signal(false);
  readonly color = signal<SchoolColor>('BLUE');
  readonly startMode = signal<'empty' | 'copy'>('empty');
  readonly copyFromId = signal<number | null>(null);
  readonly emailDomain = signal('');
  readonly email = signal('');
  readonly phone = signal('');
  readonly address = signal('');
  readonly logoPreview = signal<string | null>(null);
  readonly logoAction = signal<LogoAction>('keep');

  // inline field errors
  readonly nameError = signal('');
  readonly codeError = signal('');
  readonly copyError = signal('');
  readonly logoError = signal('');
  readonly domainError = signal('');
  readonly emailError = signal('');
  readonly saveError = signal('');

  readonly saving = signal(false);
  readonly leaving = signal(false);

  /** Live colour tokens for the preview bar inside the colour picker. */
  readonly previewPalette = computed(() => {
    const tokens = SCHOOL_COLOR_TOKENS[this.color()];
    return this.theme.isDark() ? tokens.dark : tokens.light;
  });

  readonly changed = computed(() => {
    const school = this.current();
    if (!school) {
      return (
        this.name().trim() !== '' ||
        this.code().trim() !== '' ||
        this.color() !== 'BLUE' ||
        this.startMode() !== 'empty' ||
        this.emailDomain().trim() !== '' ||
        this.email().trim() !== '' ||
        this.phone().trim() !== '' ||
        this.address().trim() !== '' ||
        this.logoAction() !== 'keep'
      );
    }
    return (
      this.name().trim() !== school.label ||
      this.code().trim().toUpperCase() !== school.code.toUpperCase() ||
      this.color() !== school.color ||
      this.emailDomain().trim() !== (school.emailDomain ?? '') ||
      this.email().trim() !== (school.email ?? '') ||
      this.phone().trim() !== (school.phone ?? '') ||
      this.address().trim() !== (school.address ?? '') ||
      this.logoAction() !== 'keep'
    );
  });

  // ---- deactivate confirmation dialog
  readonly pending = signal<SchoolInfo | null>(null);
  readonly refusal = signal<{ title: string; text: string } | null>(null);

  readonly toast = signal('');
  private toastTimer?: ReturnType<typeof setTimeout>;
  private opener: HTMLElement | null = null;
  private typing: HTMLElement | null = null;

  constructor() {
    effect(() => this.lockPage(this.panel() !== null || this.pending() !== null));
    inject(DestroyRef).onDestroy(() => {
      this.lockPage(false);
      clearTimeout(this.toastTimer);
    });
    this.reload();
  }

  private lockPage(locked: boolean): void {
    this.document.documentElement.classList.toggle('modal-open', locked);
    this.document.querySelector('app-root')?.toggleAttribute('inert', locked);
  }

  reload(): void {
    this.api.list().subscribe({
      next: (list) => {
        this.loadFailed.set(false);
        this.schools.set(list);
        const cur = this.current();
        if (cur) {
          const updated = list.find((s) => s.id === cur.id) ?? null;
          this.current.set(updated);
        }
      },
      error: () => this.loadFailed.set(true)
    });
  }

  swatchOf(color: SchoolColor): string {
    return SCHOOL_COLOR_TOKENS[color]?.swatch ?? SCHOOL_COLOR_TOKENS.BLUE.swatch;
  }

  initialsOf(school: { code: string; label: string }): string {
    const clean = school.code.trim();
    return (clean ? clean : school.label.trim()).slice(0, 3).toUpperCase();
  }

  onSearchInput(value: string): void {
    this.search.set(value);
    this.pageIndex.set(0);
  }

  setPageSize(value: string): void {
    const n = Number(value);
    if (Number.isInteger(n) && n > 0) {
      this.pageSize.set(n);
      this.pageIndex.set(0);
    }
  }

  goToPage(page: number): void {
    if (page >= 0 && page < this.totalPages()) {
      this.pageIndex.set(page);
    }
  }

  onCopySourceChange(value: string): void {
    this.copyFromId.set(value ? Number(value) : null);
    this.copyError.set('');
  }

  // ------------------------------------------------------------------ side panel

  view(school: SchoolInfo): void {
    this.show('view', school);
    setTimeout(() => this.panelTitle()?.nativeElement.focus());
  }

  edit(school: SchoolInfo | null): void {
    this.name.set(school ? school.label : '');
    this.code.set(school ? school.code : '');
    this.codeTouched.set(school !== null);
    this.color.set(school ? school.color : 'BLUE');
    this.startMode.set('empty');
    this.copyFromId.set(this.schools()?.[0]?.id ?? null);
    this.emailDomain.set(school?.emailDomain ?? '');
    this.email.set(school?.email ?? '');
    this.phone.set(school?.phone ?? '');
    this.address.set(school?.address ?? '');
    this.logoPreview.set(school?.logo ?? null);
    this.logoAction.set('keep');
    this.clearErrors();
    this.leaving.set(false);
    this.show('form', school);
    setTimeout(() => this.nameField()?.nativeElement.focus());
  }

  private show(panel: 'view' | 'form', school: SchoolInfo | null): void {
    if (this.panel() === null) {
      this.rememberFocus();
    }
    this.current.set(school);
    this.panel.set(panel);
  }

  close(): void {
    if (this.saving()) {
      return;
    }
    if (this.panel() === 'form' && this.changed() && !this.leaving()) {
      this.typing = this.document.activeElement as HTMLElement | null;
      this.leaving.set(true);
      return;
    }
    this.leave();
  }

  stay(): void {
    this.leaving.set(false);
    setTimeout(() => (this.typing?.isConnected ? this.typing : this.nameField()?.nativeElement)?.focus());
  }

  leave(): void {
    this.panel.set(null);
    this.leaving.set(false);
    this.restoreFocus();
  }

  onEscape(): void {
    if (this.pending()) {
      this.cancelPending();
    } else if (this.panel()) {
      this.close();
    }
  }

  // ------------------------------------------------------------------ form

  onNameInput(value: string): void {
    this.name.set(value);
    this.nameError.set('');
    this.saveError.set('');
    if (!this.current() && !this.codeTouched()) {
      this.code.set(suggestCode(value));
      this.codeError.set('');
    }
  }

  onCodeInput(value: string): void {
    this.codeTouched.set(true);
    this.code.set(value.toUpperCase());
    this.codeError.set('');
    this.saveError.set('');
  }

  setStartMode(mode: 'empty' | 'copy'): void {
    this.startMode.set(mode);
    this.copyError.set('');
    if (mode === 'copy' && !this.copyFromId()) {
      this.copyFromId.set(this.schools()?.[0]?.id ?? null);
    }
  }

  checkName(): boolean {
    const typed = fold(this.name());
    if (!typed) {
      this.nameError.set(this.i18n.t('schools.err.nameRequired'));
      return false;
    }
    const taken = (this.schools() ?? []).some((s) => s.id !== this.current()?.id && fold(s.label) === typed);
    this.nameError.set(taken ? this.i18n.t('schools.err.nameTaken') : '');
    return this.nameError() === '';
  }

  checkCode(): boolean {
    const cleaned = this.code().trim().toUpperCase();
    if (!CODE_PATTERN.test(cleaned)) {
      this.codeError.set(this.i18n.t('schools.err.codeRequired'));
      return false;
    }
    const taken = (this.schools() ?? []).some((s) => s.id !== this.current()?.id && s.code.toUpperCase() === cleaned);
    this.codeError.set(taken ? this.i18n.t('schools.err.codeTaken') : '');
    return this.codeError() === '';
  }

  checkDomain(): boolean {
    const value = this.emailDomain().trim();
    if (!value) {
      this.domainError.set('');
      return true;
    }
    const ok = DOMAIN_PATTERN.test(value);
    this.domainError.set(ok ? '' : this.i18n.t('schools.err.domainInvalid'));
    return ok;
  }

  checkEmail(): boolean {
    const value = this.email().trim();
    if (!value) {
      this.emailError.set('');
      return true;
    }
    const ok = EMAIL_PATTERN.test(value);
    this.emailError.set(ok ? '' : this.i18n.t('schools.err.emailInvalid'));
    return ok;
  }

  async onLogoSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    this.logoError.set('');
    if (!ALLOWED_LOGO_TYPES.has(file.type)) {
      this.logoError.set(this.i18n.t('schools.err.logoType'));
      return;
    }
    try {
      const dataUrl = await resizeLogoFile(file);
      if (dataUrlBytes(dataUrl) > MAX_LOGO_BYTES) {
        this.logoError.set(this.i18n.t('schools.err.logoSize'));
        return;
      }
      this.logoPreview.set(dataUrl);
      this.logoAction.set('upload');
    } catch {
      this.logoError.set(this.i18n.t('schools.err.logoRead'));
    }
  }

  removeLogo(): void {
    this.logoError.set('');
    this.logoPreview.set(null);
    this.logoAction.set(this.current()?.logo ? 'delete' : 'keep');
    const el = this.logoInput()?.nativeElement;
    if (el) {
      el.value = '';
    }
  }

  save(): void {
    if (this.saving()) {
      return;
    }
    this.saveError.set('');
    const okName = this.checkName();
    const okCode = this.checkCode();
    const okDomain = this.checkDomain();
    const okEmail = this.checkEmail();
    let okCopy = true;
    if (!this.current() && this.startMode() === 'copy' && !this.copyFromId()) {
      this.copyError.set(this.i18n.t('schools.err.copySource'));
      okCopy = false;
    } else {
      this.copyError.set('');
    }
    if (!okName || !okCode || !okDomain || !okEmail || !okCopy) {
      if (!okName) {
        this.nameField()?.nativeElement.focus();
      }
      return;
    }

    const school = this.current();
    if (school && !this.changed()) {
      return this.leave();
    }

    const draft: SchoolDraft = {
      code: this.code().trim().toUpperCase(),
      label: this.name().trim(),
      color: this.color(),
      emailDomain: this.emailDomain().trim() || null,
      email: this.email().trim() || null,
      phone: this.phone().trim() || null,
      address: this.address().trim() || null,
      copyFromId: !school && this.startMode() === 'copy' ? this.copyFromId() : null
    };

    const action = this.logoAction();
    const stagedLogo = this.logoPreview();

    this.saving.set(true);
    const saveBase$ = school ? this.api.update(school.id, draft) : this.api.create(draft);

    saveBase$
      .pipe(
        switchMap((saved) => this.applyLogoChange(saved, action, stagedLogo))
      )
      .subscribe({
        next: ({ saved, logoFailed }) => {
          this.saving.set(false);
          this.leave();
          this.reload();
          this.schoolContext.reload();
          if (logoFailed) {
            this.say(this.i18n.t('schools.err.logoSave'));
          } else if (!school && saved.copySummary) {
            const c = saved.copySummary;
            this.say(
              this.i18n.t('schools.toast.createdCopied', {
                name: saved.label,
                cycles: c.cycles,
                levels: c.levels,
                programmes: c.programmes,
                rules: c.rules,
                roles: c.roles
              })
            );
          } else {
            this.say(this.i18n.t(school ? 'schools.toast.saved' : 'schools.toast.created', { name: saved.label }));
          }
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.handleSaveError(err);
        }
      });
  }

  private applyLogoChange(
    saved: SchoolInfo,
    action: LogoAction,
    stagedLogo: string | null
  ): Observable<{ saved: SchoolInfo; logoFailed: boolean }> {
    if (action === 'upload' && stagedLogo) {
      return this.api.updateLogo(saved.id, stagedLogo).pipe(
        map((updated) => ({ saved: { ...updated, copySummary: saved.copySummary }, logoFailed: false })),
        catchError(() => of({ saved, logoFailed: true }))
      );
    }
    if (action === 'delete') {
      return this.api.deleteLogo(saved.id).pipe(
        map(() => ({ saved: { ...saved, logo: null }, logoFailed: false })),
        catchError(() => of({ saved, logoFailed: true }))
      );
    }
    return of({ saved, logoFailed: false });
  }

  private handleSaveError(err: unknown): void {
    const status = statusOf(err);
    const message = serverMessage(err).toLowerCase();
    if (status === 409) {
      if (message.includes('code')) {
        this.codeError.set(this.i18n.t('schools.err.codeTaken'));
      } else {
        this.nameError.set(this.i18n.t('schools.err.nameTaken'));
        this.nameField()?.nativeElement.focus();
      }
    } else if (status === 403) {
      this.saveError.set(this.i18n.t('schools.err.forbidden'));
    } else {
      this.saveError.set(serverMessage(err) || this.i18n.t('schools.err.failed'));
    }
  }

  // ------------------------------------------------------------------ activate / deactivate

  toggleActive(school: SchoolInfo): void {
    if (school.active) {
      this.rememberFocus();
      this.refusal.set(null);
      this.pending.set(school);
    } else {
      this.api.setActive(school.id, true).subscribe({
        next: (updated) => {
          this.reload();
          this.schoolContext.reload();
          if (this.current()?.id === updated.id) {
            this.current.set(updated);
          }
          this.say(this.i18n.t('schools.toast.activated', { name: updated.label }));
        },
        error: (err: unknown) => {
          this.rememberFocus();
          this.pending.set(school);
          this.refusal.set({
            title: this.i18n.t('schools.refused.title', { name: school.label }),
            text: serverMessage(err) || this.i18n.t('schools.err.failed')
          });
        }
      });
    }
  }

  deactivateText(school: SchoolInfo): string {
    if (school.exclusiveUsers === 0) {
      return this.i18n.t('schools.deactivate.text.zero');
    }
    return this.i18n.plural('schools.deactivate.text', school.exclusiveUsers);
  }

  cancelPending(): void {
    if (!this.saving()) {
      this.pending.set(null);
      this.refusal.set(null);
      this.restoreFocus();
    }
  }

  confirmDeactivate(): void {
    const school = this.pending();
    if (!school || this.saving()) {
      return;
    }
    this.saving.set(true);
    this.api.setActive(school.id, false).subscribe({
      next: (updated) => {
        this.saving.set(false);
        this.pending.set(null);
        this.refusal.set(null);
        this.reload();
        this.schoolContext.reload();
        if (this.current()?.id === updated.id) {
          this.current.set(updated);
        }
        this.say(this.i18n.t('schools.toast.deactivated', { name: updated.label }));
        this.restoreFocus();
      },
      error: (err: unknown) => {
        this.saving.set(false);
        const status = statusOf(err);
        this.refusal.set({
          title: this.i18n.t('schools.refused.title', { name: school.label }),
          text:
            status === 422
              ? this.i18n.t('schools.err.lastActive')
              : status === 403
                ? this.i18n.t('schools.err.forbidden')
                : serverMessage(err) || this.i18n.t('schools.err.failed')
        });
      }
    });
  }

  // ------------------------------------------------------------------ helpers

  private clearErrors(): void {
    this.nameError.set('');
    this.codeError.set('');
    this.copyError.set('');
    this.logoError.set('');
    this.domainError.set('');
    this.emailError.set('');
    this.saveError.set('');
  }

  private rememberFocus(): void {
    this.opener = this.document.activeElement as HTMLElement | null;
  }

  private restoreFocus(): void {
    const opener = this.opener;
    setTimeout(() => opener?.isConnected && opener.focus());
  }

  private say(message: string): void {
    this.toast.set(message);
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(''), 5500);
  }
}

/** Suggests a 2 to 10 char uppercase code from a school name (e.g. "Faculty of Science" -> "FOS"). */
export function suggestCode(label: string): string {
  const ascii = label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9\s-]/g, ' ')
    .trim();
  if (!ascii) {
    return '';
  }
  const words = ascii.split(/[\s-]+/).filter(Boolean);
  if (words.length >= 2) {
    return words
      .map((w) => w[0]!)
      .join('')
      .toUpperCase()
      .slice(0, 10);
  }
  return words[0]!.toUpperCase().slice(0, 4);
}

/** Decodes the byte size of a base64 data URL. */
export function dataUrlBytes(dataUrl: string): number {
  const idx = dataUrl.indexOf(',');
  if (idx < 0) {
    return 0;
  }
  const b64 = dataUrl.slice(idx + 1);
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - padding;
}

/** Resizes a browser File (PNG/JPEG/WebP) to fit within 256x256 px using an offscreen canvas. */
export function resizeLogoFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read failed'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('decode failed'));
      img.onload = () => {
        const scale = Math.min(1, MAX_LOGO_DIM / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('canvas unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const png = canvas.toDataURL('image/png');
        if (dataUrlBytes(png) <= MAX_LOGO_BYTES) {
          resolve(png);
          return;
        }
        const webp = canvas.toDataURL('image/webp', 0.85);
        if (webp.startsWith('data:image/webp') && dataUrlBytes(webp) <= MAX_LOGO_BYTES) {
          resolve(webp);
          return;
        }
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function statusOf(err: unknown): number {
  return err instanceof HttpErrorResponse ? err.status : 0;
}

function serverMessage(err: unknown): string {
  if (err instanceof HttpErrorResponse && err.error && typeof err.error === 'object' && 'message' in err.error) {
    return String((err.error as { message?: unknown }).message ?? '');
  }
  return '';
}
