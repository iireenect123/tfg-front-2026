import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  Area,
  FundingProgramDto,
  ProjectEntityRequest,
  ProjectDto,
  ProjectInstitution,
  ProjectInstitutionViewDto
} from './models';

type SetInstitutionsResponse = ProjectInstitutionViewDto[] | { institutions?: ProjectInstitutionViewDto[] } | null;

@Injectable({
  providedIn: 'root'
})
export class ProjectsApiService {
  private readonly baseUrl = `${environment.apiUrl}/api/projects`;

  constructor(private readonly http: HttpClient) {}

  getAll(includeDeleted = false): Observable<ProjectDto[]> {
    let params = new HttpParams();
    if (includeDeleted) {
      params = params.set('includeDeleted', 'true');
    }

    return this.http.get<Array<Record<string, unknown>>>(this.baseUrl, { params }).pipe(
      map((items) => (items ?? []).map((item) => this.toProjectDto(item)))
    );
  }

  getById(projectId: number): Observable<ProjectDto> {
    return this.http.get<Record<string, unknown>>(`${this.baseUrl}/${projectId}`).pipe(
      map((item) => this.toProjectDto(item))
    );
  }

  getAreas(projectId: number): Observable<Area[]> {
    return this.http.get<Area[]>(`${this.baseUrl}/${projectId}/areas`);
  }

  create(payload: ProjectEntityRequest): Observable<ProjectDto> {
    return this.http.post<Record<string, unknown>>(this.baseUrl, this.toProjectApiPayload(payload)).pipe(
      map((item) => this.toProjectDto(item))
    );
  }

  update(projectId: number, payload: ProjectEntityRequest): Observable<ProjectDto> {
    return this.http.put<Record<string, unknown>>(`${this.baseUrl}/${projectId}`, this.toProjectApiPayload(payload)).pipe(
      map((item) => this.toProjectDto(item))
    );
  }

  delete(projectId: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${projectId}`);
  }

  getInstitutions(projectId: number): Observable<ProjectInstitutionViewDto[]> {
    return this.http.get<ProjectInstitutionViewDto[]>(`${this.baseUrl}/${projectId}/institutions`);
  }

  setInstitutions(projectId: number, institutions: ProjectInstitution[]): Observable<ProjectInstitutionViewDto[]> {
    const payload = institutions.map((item) => ({
      institutionId: item.institutionId,
      isCoordinator: item.isCoordinator,
      budgetInstitution: item.budgetInstitution
    }));

    return this.http.put<SetInstitutionsResponse>(`${this.baseUrl}/${projectId}/institutions`, payload).pipe(
      map((response) => {
        if (!response) {
          return [];
        }
        return Array.isArray(response)
          ? response
          : (Array.isArray(response.institutions) ? response.institutions : []);
      })
    );
  }

  getFundingProgramById(id: number): Observable<FundingProgramDto> {
    return this.http.get<FundingProgramDto>(`${environment.apiUrl}/api/funding-programs/${id}`);
  }

  setAreas(projectId: number, areaIds: number[]): Observable<void> {
    return this.http.put<void>(`${this.baseUrl}/${projectId}/areas`, areaIds);
  }

  private toProjectApiPayload(payload: ProjectEntityRequest): Record<string, unknown> {
    return {
      ...payload,
      start_date: payload.startDate ?? null
    };
  }

  private toProjectDto(item: Record<string, unknown>): ProjectDto {
    return {
      ...(item as unknown as ProjectDto),
      startDate: this.toNullableString(item['startDate']) ?? this.toNullableString(item['start_date'])
    };
  }

  private toNullableString(value: unknown): string | null {
    if (typeof value !== 'string') {
      return null;
    }
    const normalized = value.trim();
    return normalized ? normalized : null;
  }
}


