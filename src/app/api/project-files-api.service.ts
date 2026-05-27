import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { ProjectFileEntity, ProjectFileRole } from './models';

@Injectable({
  providedIn: 'root'
})
export class ProjectFilesApiService {
  private readonly baseUrl = `${environment.apiUrl}/api/projects`;

  constructor(private readonly http: HttpClient) {}

  uploadProjectFile(projectId: number, file: File, fileRole?: string | null): Observable<ProjectFileEntity> {
    if (!Number.isFinite(Number(projectId)) || Number(projectId) <= 0) {
      return throwError(() => new Error('projectId inválido para la subida de archivos.'));
    }
    if (!file) {
      return throwError(() => new Error('No se ha seleccionado ningún archivo.'));
    }

    const body = new FormData();
    body.append('file', file, file.name);
    if (fileRole) {
      body.append('fileRole', fileRole);
    }

    return this.http.post<ProjectFileEntity>(`${this.baseUrl}/${projectId}/files`, body);
  }

  getProjectFiles(projectId: number): Observable<ProjectFileEntity[]> {
    return this.http.get<ProjectFileEntity[]>(`${this.baseUrl}/${projectId}/files`);
  }

  downloadProjectFile(projectId: number, fileId: number, userId: number): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/${projectId}/files/${fileId}/download`, {
      params: { userId: String(userId) },
      responseType: 'blob'
    });
  }

  deleteProjectFile(projectId: number, fileId: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${projectId}/files/${fileId}`);
  }

 
  upload(projectId: number, file: File, role: ProjectFileRole): Observable<ProjectFileEntity> {
    return this.uploadProjectFile(projectId, file, role);
  }
}
