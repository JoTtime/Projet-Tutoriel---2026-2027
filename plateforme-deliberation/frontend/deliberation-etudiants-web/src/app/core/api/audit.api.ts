import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import { AuditFieldChange, AuditLogEntry, AuditPage, AuditQuery, AuditSummary } from '../models/audit.model';

/**
 * Read-only audit journal API (PB-06) backed by `/api/v1/audit`.
 * Every endpoint requires VIEW_AUDIT and is school-scoped by the server.
 */
@Injectable({ providedIn: 'root', useFactory: () => inject(HttpAuditApi) })
export abstract class AuditApi {
  abstract search(query: AuditQuery): Observable<AuditPage>;
  abstract summary(school?: string): Observable<AuditSummary>;
  abstract get(id: number): Observable<AuditLogEntry>;
  abstract exportCsv(filters: Omit<AuditQuery, 'page' | 'size'>): Observable<Blob>;
}

interface BackendChange {
  champ: string;
  avant: string | null;
  apres: string | null;
}

interface BackendAuditRecord {
  id: number;
  date: string;
  entite: string;
  entiteId: number | null;
  action: string;
  auteur: string | null;
  auteurLogin: string | null;
  ecoleCode: string | null;
  adresseIp: string | null;
  motif: string | null;
  sensible: boolean;
  changements: BackendChange[];
  avant: Record<string, unknown> | null;
  apres: Record<string, unknown> | null;
}

interface BackendPage<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

interface BackendAuditSummary {
  total: number;
  last7Days: number;
  sensitiveCount: number;
  securityViolations: number;
  activeActors: number;
  perDay: number[];
  byAction: { action: string; count: number }[];
  actions: string[];
  entities: string[];
  recentSensitive: BackendAuditRecord[];
}

function mapChange(c: BackendChange): AuditFieldChange {
  return { field: c.champ, before: c.avant, after: c.apres };
}

function mapEntry(r: BackendAuditRecord): AuditLogEntry {
  return {
    id: r.id,
    date: r.date,
    entity: r.entite,
    entityId: r.entiteId,
    action: r.action,
    actor: r.auteur,
    actorLogin: r.auteurLogin,
    schoolCode: r.ecoleCode,
    ipAddress: r.adresseIp,
    reason: r.motif,
    sensitive: r.sensible,
    changes: (r.changements ?? []).map(mapChange),
    before: r.avant ?? null,
    after: r.apres ?? null
  };
}

@Injectable({ providedIn: 'root' })
export class HttpAuditApi extends AuditApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${API_BASE_URL}/audit`;

  search(query: AuditQuery): Observable<AuditPage> {
    let params = this.filterParams(query)
      .set('page', String(query.page))
      .set('size', String(query.size));
    return this.http.get<BackendPage<BackendAuditRecord>>(this.base, { params }).pipe(
      map((res) => ({
        entries: res.content.map(mapEntry),
        page: res.page,
        size: res.size,
        totalElements: res.totalElements,
        totalPages: res.totalPages
      }))
    );
  }

  summary(school?: string): Observable<AuditSummary> {
    let params = new HttpParams();
    if (school) {
      params = params.set('ecole', school);
    }
    return this.http.get<BackendAuditSummary>(`${this.base}/summary`, { params }).pipe(
      map((res) => ({
        total: res.total,
        last7Days: res.last7Days,
        sensitiveCount: res.sensitiveCount,
        securityViolations: res.securityViolations,
        activeActors: res.activeActors,
        perDay: res.perDay ?? [],
        byAction: res.byAction ?? [],
        actions: res.actions ?? [],
        entities: res.entities ?? [],
        recentSensitive: (res.recentSensitive ?? []).map(mapEntry)
      }))
    );
  }

  get(id: number): Observable<AuditLogEntry> {
    return this.http.get<BackendAuditRecord>(`${this.base}/${id}`).pipe(map(mapEntry));
  }

  exportCsv(filters: Omit<AuditQuery, 'page' | 'size'>): Observable<Blob> {
    const params = this.filterParams(filters);
    return this.http.get(`${this.base}/export`, { params, responseType: 'blob' });
  }

  private filterParams(filters: Omit<AuditQuery, 'page' | 'size'>): HttpParams {
    let params = new HttpParams();
    if (filters.q?.trim()) {
      params = params.set('q', filters.q.trim());
    }
    if (filters.action) {
      params = params.set('action', filters.action);
    }
    if (filters.entity) {
      params = params.set('entite', filters.entity);
    }
    if (filters.school) {
      params = params.set('ecole', filters.school);
    }
    if (filters.from) {
      params = params.set('from', filters.from);
    }
    if (filters.to) {
      params = params.set('to', filters.to);
    }
    if (filters.sensitive) {
      params = params.set('sensitive', 'true');
    }
    return params;
  }
}
