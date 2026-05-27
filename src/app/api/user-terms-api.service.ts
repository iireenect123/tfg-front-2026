import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { UserTermsAcceptance } from './models';

@Injectable({
  providedIn: 'root'
})
export class UserTermsApiService {
  private readonly baseUrl = `${environment.apiUrl}/api/user-terms-acceptances`;

  constructor(private readonly http: HttpClient) {}

  acceptTerms(userId: number, acceptedAt: string): Observable<void> {
    const body: Partial<UserTermsAcceptance> = { userId, acceptedAt };
    return this.http.post(this.baseUrl, body, { responseType: 'text' }).pipe(
      map(() => undefined)
    );
  }

  getLatestByUserId(userId: number): Observable<UserTermsAcceptance> {
    return this.http.get<UserTermsAcceptance>(`${this.baseUrl}/user/${userId}/latest`);
  }
}
