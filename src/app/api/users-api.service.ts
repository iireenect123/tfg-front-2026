import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { UpdateRoleRequest, UpdateUserProfileRequest, UserDto } from './models';

@Injectable({
  providedIn: 'root'
})
export class UsersApiService {
  private readonly usersUrl = `${environment.apiUrl}/api/users`;

  constructor(private readonly http: HttpClient) {}

  getUsers(includeDeleted = false): Observable<UserDto[]> {
    let params = new HttpParams();
    if (includeDeleted) {
      params = params.set('includeDeleted', 'true');
    }

    return this.http.get<UserDto[]>(this.usersUrl, { params });
  }

  deleteUser(userId: number | string): Observable<void> {
    return this.http.delete<void>(`${this.usersUrl}/${userId}`);
  }

  updateRole(userId: number | string, role: 'ADMIN' | 'USER'): Observable<UserDto> {
    const body: UpdateRoleRequest = { role };
    return this.http.put<UserDto>(`${this.usersUrl}/${userId}/role`, body);
  }

  updateProfile(userId: number | string, payload: UpdateUserProfileRequest): Observable<UserDto> {
    return this.http.put<UserDto>(`${this.usersUrl}/${userId}/profile`, payload);
  }

  updateNotificationSettings(userId: number | string, notifyAccessRequestEmails: boolean): Observable<UserDto> {
    return this.http.put<UserDto>(`${this.usersUrl}/${userId}/notification-settings`, { notifyAccessRequestEmails });
  }
}
