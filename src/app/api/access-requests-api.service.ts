import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { AccessRequest, AccessRequestStatus } from './models';

@Injectable({
  providedIn: 'root'
})
export class AccessRequestsApiService {
  private readonly baseUrl = `${environment.apiUrl}/api/access-requests`;

  constructor(private readonly http: HttpClient) {}

  createRequest(payload: AccessRequest): Observable<AccessRequest> {
    const body = {
      projectId: payload.projectId,
      requesterUserId: payload.requesterUserId,
      reason: String(payload.reason ?? '').trim()
    };
    return this.http.post<AccessRequest>(this.baseUrl, body);
  }

  getReceived(status: AccessRequestStatus, userId: number): Observable<AccessRequest[]> {
    const params = new HttpParams()
      .set('userId', String(userId))
      .set('status', status);
    return this.http.get<AccessRequest[]>(this.baseUrl, { params });
  }

  getSent(userId: number, status?: AccessRequestStatus): Observable<AccessRequest[]> {
    let params = new HttpParams().set('userId', String(userId));
    if (status) {
      params = params.set('status', status);
    }
    return this.http.get<AccessRequest[]>(`${this.baseUrl}/sent`, { params });
  }

  approve(payload: AccessRequest): Observable<AccessRequest> {
    const body = {
      resolvedByUserId: payload.resolvedByUserId,
      decisionComment: String(payload.decisionComment ?? '').trim()
    };
    return this.http.put<AccessRequest>(`${this.baseUrl}/${payload.id}/approve`, body);
  }

  reject(payload: AccessRequest): Observable<AccessRequest> {
    const body = {
      resolvedByUserId: payload.resolvedByUserId,
      decisionComment: String(payload.decisionComment ?? '').trim()
    };
    return this.http.put<AccessRequest>(`${this.baseUrl}/${payload.id}/reject`, body);
  }

}

