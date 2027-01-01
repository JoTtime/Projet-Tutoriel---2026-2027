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
import { SelectOption } from '../select/select.component';

const RECENT_PREFIX = 'delibero.recent.';

let nextMultiId = 0;

/**
 * Searchable dropdown that picks ONE OR MORE values (`string[]`), usable with formControlName / ngModel.
 * Selected values appear as chips inside the field; clicking an option toggles it and keeps the list open.
 * The list is portaled (`appPortal`) and fixed on screen so dialogs and view transitions never clip or offset it.
 */
@Component({
  selector: 'app-multi-select',
  imports: [IconComponent, TranslatePipe, PortalDirective],
  templateUrl: './multi-select.component.html',
  styleUrl: './multi-select.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => MultiSelectComponent), multi: true }]
})
export class MultiSelectComponent implements ControlValueAccessor {
  readonly options = input.required<SelectOption[]>();
  readonly placeholder = input('');
  readonly inputId = input<string>();
  readonly labelledBy = input<string>();
  readonly describedBy = input('');
  readonly invalid = input(false);
  readonly recentKey = input<string | null>(null);
  readonly defaultLimit = input<number>(0);
  /** Optional shortcut label in the panel header to select every enabled option (e.g. "All my schools"). */
  readonly selectAllLabel = input('');

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly doc = inject(DOCUMENT);
  private readonly panelEl = viewChild<ElementRef<HTMLElement>>('panelEl');
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');

  readonly listId = `multi-select-list-${nextMultiId++}`;
  readonly values = signal<string[]>([]);
  readonly disabled = signal(false);
  readonly open = signal(false);
  readonly active = signal(0);
  readonly query = signal('');
  private readonly recentVersion = signal(0);

  readonly selectedOptions = computed<SelectOption[]>(() => {
    const byValue = new Map(this.options().map((o) => [o.value, o]));
    return this.values().map((v) => byValue.get(v) ?? { value: v, label: v });
  });

  readonly enabledOptions = computed(() => this.options().filter((o) => !o.disabled));

  readonly allSelected = computed(() => {
    const enabled = this.enabledOptions();
    if (enabled.length === 0) {
      return false;
    }
    const chosen = new Set(this.values());
    return enabled.every((o) => chosen.has(o.value));
  });

  readonly shown = computed<SelectOption[]>(() => {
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
    const chosen = this.values();
    const picked: SelectOption[] = [];
    for (const val of [...chosen, ...recentValues]) {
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

  readonly isCapped = computed(
    () => !fold(this.query()) && this.defaultLimit() > 0 && this.options().length > this.shown().length
  );
  readonly panelStyle = signal<Record<string, string>>({});

  private onChange: (value: string[]) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  private isInside(target: EventTarget | null): boolean {
    if (!(target instanceof Node)) {
      return false;
    }
    return this.host.nativeElement.contains(target) || (this.panelEl()?.nativeElement.contains(target) ?? false);
  }

  private readonly closeOnScroll = (event: Event): void => {
    if (!this.isInside(event.target)) {
      this.close();
    }
  };
  private readonly closeOnOutsideClick = (event: MouseEvent): void => {
    if (!this.isInside(event.target)) {
      this.close();
    }
  };
  private readonly closeOnResize = (): void => this.close();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.unlisten());
  }

  optionId(index: number): string {
    return `${this.listId}-${index}`;
  }

  isSelected(value: string): boolean {
    return this.values().includes(value);
  }

  // ------------------------------------------------------------------ ControlValueAccessor

  writeValue(value: string[] | null): void {
    this.values.set(Array.isArray(value) ? [...value] : []);
  }

  registerOnChange(fn: (value: string[]) => void): void {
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

  // ------------------------------------------------------------------ open / close / toggle

  focusAndOpen(): void {
    if (this.disabled()) {
      return;
    }
    this.searchInput()?.nativeElement.focus();
    this.openList();
  }

  toggleOpen(): void {
    if (this.open()) {
      this.close();
    } else {
      this.focusAndOpen();
    }
  }

  openList(): void {
    if (this.open() || this.disabled() || this.options().length === 0) {
      return;
    }
    this.positionPanel();
    const firstEnabled = this.shown().findIndex((o) => !o.disabled);
    this.active.set(firstEnabled >= 0 ? firstEnabled : 0);
    this.open.set(true);
    this.doc.addEventListener('scroll', this.closeOnScroll, true);
    this.doc.addEventListener('mousedown', this.closeOnOutsideClick, true);
    window.addEventListener('resize', this.closeOnResize);
  }

  close(): void {
    if (this.open()) {
      this.open.set(false);
      this.query.set('');
      this.unlisten();
      this.onTouched();
    }
  }

  toggleOption(option: SelectOption): void {
    if (this.disabled() || option.disabled) {
      return;
    }
    const current = this.values();
    const next = current.includes(option.value)
      ? current.filter((v) => v !== option.value)
      : [...current, option.value];
    if (!current.includes(option.value)) {
      this.rememberRecent(option.value);
    }
    this.commit(next);
    this.query.set('');
    // Chips may wrap to another line, so reposition the panel smoothly.
    setTimeout(() => {
      if (this.open()) {
        this.positionPanel();
      }
    });
  }

  removeChip(value: string, event: Event): void {
    event.stopPropagation();
    if (this.disabled()) {
      return;
    }
    this.commit(this.values().filter((v) => v !== value));
    if (this.open()) {
      setTimeout(() => this.positionPanel());
    }
  }

  selectAll(): void {
    if (this.disabled()) {
      return;
    }
    const next = this.enabledOptions().map((o) => o.value);
    this.commit(next);
    setTimeout(() => {
      if (this.open()) {
        this.positionPanel();
      }
    });
  }

  clearAll(): void {
    if (this.disabled()) {
      return;
    }
    this.commit([]);
    setTimeout(() => {
      if (this.open()) {
        this.positionPanel();
      }
    });
  }

  onType(text: string): void {
    this.openList();
    this.query.set(text);
    this.active.set(0);
  }

  onBlur(): void {
    if (!this.open()) {
      this.onTouched();
    }
  }

  onKey(event: KeyboardEvent): void {
    const options = this.shown();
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
      case 'Enter': {
        event.preventDefault();
        if (this.open()) {
          const option = options[this.active()];
          if (option) {
            this.toggleOption(option);
          }
        } else {
          this.openList();
        }
        return;
      }
      case 'Backspace': {
        if (!this.query() && this.values().length > 0 && !this.disabled()) {
          this.commit(this.values().slice(0, -1));
        }
        return;
      }
      case 'Escape': {
        if (this.open()) {
          event.preventDefault();
          event.stopPropagation();
          this.close();
        }
        return;
      }
      case 'Tab': {
        this.close();
        return;
      }
    }
  }

  // ------------------------------------------------------------------ helpers

  private commit(next: string[]): void {
    this.values.set(next);
    this.onChange(next);
    this.onTouched();
  }

  private positionPanel(): void {
    const triggerEl = this.host.nativeElement.querySelector('.trg');
    if (!triggerEl) {
      return;
    }
    const trigger = triggerEl.getBoundingClientRect();
    const wanted = Math.min(280, this.options().length * 58 + 44);
    const below = window.innerHeight - trigger.bottom - 12;
    const above = trigger.top - 12;
    const up = below < wanted && above > below;
    const maxHeight = Math.max(150, Math.min(280, up ? above : below));
    this.panelStyle.set({
      left: `${trigger.left}px`,
      minWidth: `${trigger.width}px`,
      maxWidth: `${Math.max(trigger.width, 340)}px`,
      maxHeight: `${maxHeight}px`,
      ...(up ? { bottom: `${window.innerHeight - trigger.top + 6}px` } : { top: `${trigger.bottom + 6}px` })
    });
  }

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
