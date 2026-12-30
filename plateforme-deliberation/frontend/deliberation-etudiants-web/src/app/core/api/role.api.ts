import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import { Permission } from '../models/permission.model';
import { PermissionGroup, RoleDraft, RoleInfo } from '../models/role-info.model';

/** Exact shape of the backend answer (record RoleResponse). */
interface BackendRole {
  id: number;
  code: string;
  libelle: string;
  client: 'WEB' | 'MOBILE';
  actif: boolean;
  ecole: string | null;
  permissions: Permission[];
  utilisateurs: number;
  modifiable: boolean;
}

/** Roles and their permissions (PB-63), against the backend `/api/v1/roles`. Every change is written to the audit log. */
@Injectable({ providedIn: 'root' })
export class RoleApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${API_BASE_URL}/roles`;

  /** The shared roles and those of the person's schools. */
  list(): Observable<RoleInfo[]> {
    return this.http.get<BackendRole[]>(this.url).pipe(map((roles) => roles.map(toRole)));
  }

  /** The permissions that can be ticked, grouped by area in the order of the server. */
  permissions(): Observable<PermissionGroup[]> {
    return this.http.get<{ code: Permission; domaine: string }[]>(`${this.url}/permissions`).pipe(
      map((list) => {
        const groups: PermissionGroup[] = [];
        for (const { code, domaine } of list) {
          const group = groups.find((g) => g.area === domaine);
          if (group) {
            group.permissions.push(code);
          } else {
            groups.push({ area: domaine, permissions: [code] });
          }
        }
        return groups;
      })
    );
  }

  /** school null: a role shared by every school. */
  create(draft: RoleDraft, school: string | null): Observable<RoleInfo> {
    return this.http.post<BackendRole>(this.url, { libelle: draft.label, ecole: school, permissions: draft.permissions }).pipe(map(toRole));
  }

  update(id: number, draft: RoleDraft): Observable<RoleInfo> {
    return this.http.put<BackendRole>(`${this.url}/${id}`, { libelle: draft.label, permissions: draft.permissions }).pipe(map(toRole));
  }

  setActive(id: number, active: boolean): Observable<RoleInfo> {
    return this.http.patch<BackendRole>(`${this.url}/${id}/status`, { actif: active }).pipe(map(toRole));
  }

  remove(id: number): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}`);
  }
}

function toRole(r: BackendRole): RoleInfo {
  return {
    id: r.id,
    code: r.code,
    label: r.libelle,
    client: r.client,
    active: r.actif,
    school: r.ecole,
    permissions: r.permissions,
    users: r.utilisateurs,
    editable: r.modifiable
  };
}
