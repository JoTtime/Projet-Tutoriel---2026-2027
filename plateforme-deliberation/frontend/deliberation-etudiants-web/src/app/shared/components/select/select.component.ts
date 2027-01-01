import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  forwardRef,
  inject,
  input,
  signal,
  viewChild
} from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

import { fold } from '../../../core/i18n/fold';
import { TranslatePipe } from '../../../core/i18n/t.pipe';
import { PortalDirective } from '../../directives/portal.directive';
import { IconComponent } from '../icon/icon.component';

/** One choice of the dropdown. */
export interface SelectOption {
  value: string;
  label: string;
  /** Small explanation under the label. */
  hint?: string;
  /** Small tag after the label (for example "Web" or "Mobile", or a school code). */
  badge?: string;
  badgeTone?: 'blue' | 'amber';
  disabled?: boolean;
}

const RECENT_PREFIX = 'delibero.recent.';

let nextId = 0;

/**
 * Dropdown that picks ONE value, usable with formControlName / ngModel.
 * Keyboard: Arrow keys, Home, End, Enter or Space to choose, Escape to close, letters to jump.
 * With [searchable], for a long list: the person types and only the matching options stay (capitals and accents ignored).
 * The list is positioned on the screen (fixed) so that a dialog with a scroll never clips it,
 * and it opens upwards when there is no room below.
 */
@Component({
  selector: 'app-select',
  imports: [IconComponent, TranslatePipe, PortalDirective],
  templateUrl: './select.component.html',
  styleUrl: './select.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.compact]': 'compact()' },
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => SelectComponent), multi: true }]
})
export class SelectComponent implements ControlValueAccessor {
  readonly options = input.required<SelectOption[]>();
  readonly placeholder = input('');
  /** id of the trigger button, so that a <label for="..."> works. */
  readonly inputId = input<string>();
  /** id of the element that names the dropdown, when there is no <label for>. */
  readonly labelledBy = input<string>();
  /** id of the message shown under the field, read with it by screen readers. */
  readonly describedBy = input('');
  readonly invalid = input(false);
  readonly searchable = input(false);
  /** Compact height for filter toolbars and table page-size selectors. */
  readonly compact = input(false);
  /** Optional localStorage key to remember the last N chosen values (shown by default before typing). */
  readonly recentKey = input<string | null>(null);
  /** Maximum options shown when query is empty (e.g. 5 for long searchable dropdowns); 0 shows all. */
  readonly defaultLimit = input<number>(0);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly doc = inject(DOCUMENT);
  private readonly panelEl = viewChild<ElementRef<HTMLElement>>('panelEl');

  readonly listId = `select-list-${nextId++}`;
  readonly value = signal<string | null>(null);
  readonly disabled = signal(false);
  readonly open = signal(false);
  readonly active = signal(0);
  /** Text typed in a searchable list. */
  readonly query = signal('');
  private readonly recentVersion = signal(0);

  /** Options shown when open: matching search results, or recent-N default when query is empty. */
  readonly shown = computed(() => {
    const all = this.options();
    const wanted = fold(this.query());
    if (wanted) {
      return all.filter(
        (o) =>
          fold(o.label).includes(wanted) ||
          (o.hint ? fold(o.hint).includes(wanted) : false) ||
          (o.badge ? fold(o.badge).includes(wanted) : false)
      );
    }
    const limit = this.defaultLimit();
    if (limit <= 0 || all.length <= limit) {
      return all;
    }
    this.recentVersion();
    const recentValues = this.readRecent();
    const picked: SelectOption[] = [];
    for (const val of recentValues) {
      const match = all.find((o) => o.value === val);
      if (match && !picked.includes(match)) {
        picked.push(match);
      }
      if (picked.length >= limit) {
        break;
      }
    }
    for (const o of all) {
      if (picked.length >= limit) {
        break;
      }
      if (!picked.includes(o)) {
        picked.push(o);
      }
    }
    return picked;
  });

  readonly isCapped = computed(() => !fold(this.query()) && this.defaultLimit() > 0 && this.options().length > this.defaultLimit());
  readonly panelStyle = signal<Record<string, string>>({});

  readonly selected = computed(() => this.options().find((o) => o.value === this.value()) ?? null);

  private onChange: (value: string) => void = () => undefined;
  private onTouched: () => void = () => undefined;
  private isInside(target: EventTarget | null): boolean {
    if (!(target instanceof Node)) {
      return false;
    }
    return this.host.nativeElement.contains(target) || (this.panelEl()?.nativeElement.contains(target) ?? false);
  }

  private readonly closeOnScroll = (event: Event): void => {
    // scrolling inside the list itself must not close it
    if (!this.isInside(event.target)) {
      this.close();
    }
  };
  private readonly closeOnOutsideClick = (event: MouseEvent): void => {
    if (!this.isInside(event.target)) {
      this.close();
    }
  };

  constructor() {
    inject(DestroyRef).onDestroy(() => this.unlisten());
  }

  optionId(index: number): string {
    return `${this.listId}-${index}`;
  }

  // ------------------------------------------------------------------ ControlValueAccessor

  writeValue(value: string | null): void {
    this.value.set(value ?? null);
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.disabled.set(disabled);
    if (disabled) {
      this.close();
    }
  }

  // ------------------------------------------------------------------ open / close / choose

  toggle(): void {
    this.open() ? this.close() : this.openList();
  }

  openList(): void {
    if (this.open() || this.disabled() || this.options().length === 0) {
      return;
    }
    const trigger = this.host.nativeElement.querySelector('.trg')!.getBoundingClientRect();
    const wanted = Math.min(280, this.options().length * 58 + 12);
    const below = window.innerHeight - trigger.bottom - 12;
    const above = trigger.top - 12;
    const up = below < wanted && above > below;
    const maxHeight = Math.max(140, Math.min(280, up ? above : below));
    this.panelStyle.set({
      left: `${trigger.left}px`,
      minWidth: `${trigger.width}px`,
      maxWidth: `${Math.max(trigger.width, 320)}px`,
      maxHeight: `${maxHeight}px`,
      ...(up ? { bottom: `${window.innerHeight - trigger.top + 6}px` } : { top: `${trigger.bottom + 6}px` })
    });
    const index = this.shown().findIndex((o) => o.value === this.value() && !o.disabled);
    const firstEnabled = this.shown().findIndex((o) => !o.disabled);
    this.active.set(index >= 0 ? index : firstEnabled >= 0 ? firstEnabled : 0);
    this.open.set(true);
    this.doc.addEventListener('scroll', this.closeOnScroll, true);
    this.doc.addEventListener('mousedown', this.closeOnOutsideClick, true);
    window.addEventListener('resize', this.closeOnResize);
    setTimeout(() => this.scrollToActive());
  }

  close(): void {
    if (this.open()) {
      this.open.set(false);
      this.query.set('');
      this.unlisten();
    }
  }

  pick(option: SelectOption): void {
    if (option.disabled) {
      return;
    }
    this.value.set(option.value);
    this.rememberRecent(option.value);
    this.onChange(option.value);
    this.onTouched();
    this.close();
  }

  onBlur(): void {
    if (!this.open()) {
      this.onTouched();
    }
  }

  onType(text: string): void {
    this.openList();
    this.query.set(text);
    this.active.set(0);
  }

  onKey(event: KeyboardEvent): void {
    const options = this.shown();
    if (this.searchable() && (event.key === ' ' || event.key === 'Home' || event.key === 'End')) {
      return; // they belong to the text being typed
    }
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        event.preventDefault();
        if (!this.open()) {
          this.openList();
          return;
        }
        if (options.length === 0) {
          return;
        }
        const step = event.key === 'ArrowDown' ? 1 : -1;
        this.active.set((this.active() + step + options.length) % options.length);
        this.scrollToActive();
        return;
      }
      case 'Home':
      case 'End':
        if (this.open()) {
          event.preventDefault();
          this.active.set(event.key === 'Home' ? 0 : options.length - 1);
          this.scrollToActive();
        }
        return;
      case 'Enter':
      case ' ':
        event.preventDefault();
        if (this.open()) {
          const option = options[this.active()];
          if (option) {
            this.pick(option);
          }
        } else {
          this.openList();
        }
        return;
      case 'Escape':
        if (this.open()) {
          // closes the list only: the dialog around must stay open
          event.preventDefault();
          event.stopPropagation();
          this.close();
        }
        return;
      case 'Tab':
        this.close();
        return;
      default:
        if (!this.searchable() && event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
          const letter = event.key.toLowerCase();
          const from = this.open() ? this.active() + 1 : 0;
          const ordered = [...options.slice(from), ...options.slice(0, from)];
          const hit = ordered.find((o) => o.label.toLowerCase().startsWith(letter));
          if (hit) {
            const index = options.indexOf(hit);
            if (this.open()) {
              this.active.set(index);
              this.scrollToActive();
            } else {
              this.pick(hit);
            }
          }
        }
    }
  }

  // ------------------------------------------------------------------ helpers

  private readonly closeOnResize = (): void => this.close();

  private unlisten(): void {
    this.doc.removeEventListener('scroll', this.closeOnScroll, true);
    this.doc.removeEventListener('mousedown', this.closeOnOutsideClick, true);
    window.removeEventListener('resize', this.closeOnResize);
  }

  private scrollToActive(): void {
    this.panelEl()?.nativeElement.querySelector(`#${this.optionId(this.active())}`)?.scrollIntoView({ block: 'nearest' });
  }

  private readRecent(): string[] {
    const key = this.recentKey();
    if (!key) {
      return [];
    }
    try {
      const raw = localStorage.getItem(RECENT_PREFIX + key);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
    } catch {
      return [];
    }
  }

  private rememberRecent(val: string): void {
    const key = this.recentKey();
    if (!key || !val) {
      return;
    }
    const max = Math.max(5, this.defaultLimit());
    const next = [val, ...this.readRecent().filter((v) => v !== val)].slice(0, max);
    try {
      localStorage.setItem(RECENT_PREFIX + key, JSON.stringify(next));
      this.recentVersion.update((v) => v + 1);
    } catch {
      /* storage unavailable */
    }
  }
}
