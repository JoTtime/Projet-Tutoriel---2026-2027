import { Injectable, computed, inject, signal } from '@angular/core';

import { JurySessionApi } from '../api/jury-session.api';
import { JurySession } from '../models/session.model';

/** Session chosen in the drawer "Change session". The first one of the list is the current one. */
@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly api = inject(JurySessionApi);

  readonly sessions = signal<JurySession[]>([]);
  readonly selectedId = signal<number | null>(null);
  readonly current = computed<JurySession | null>(() => {
    const list = this.sessions();
    return list.find((s) => s.id === this.selectedId()) ?? list.at(0) ?? null;
  });
  readonly active = computed(() => this.sessions().filter((s) => s.status !== 'ARCHIVEE'));
  readonly archived = computed(() => this.sessions().filter((s) => s.status === 'ARCHIVEE'));

  load(): void {
    if (this.sessions().length === 0) {
      this.api.list().subscribe((list) => this.sessions.set(list));
    }
  }

  select(id: number): void {
    this.selectedId.set(id);
  }
}
