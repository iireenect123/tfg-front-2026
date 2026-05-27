import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { Institution } from './models';

interface CreateInstitutionRequest {
  name: string;
  country?: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class InstitutionsApiService {
  private readonly baseUrl = `${environment.apiUrl}/api/institutions`;

  constructor(private readonly http: HttpClient) {}

  getAll(): Observable<Institution[]> {
    return this.http.get<Institution[]>(this.baseUrl);
  }

  searchByName(query: string): Observable<Institution[]> {
    const params = new HttpParams().set('q', query.trim());
    return this.http.get<Institution[]>(this.baseUrl, { params });
  }

  create(payload: CreateInstitutionRequest): Observable<Institution> {
    const body = {
      name: payload.name.trim(),
      country: payload.country?.trim() || null
    };

    return this.http.post<Institution>(this.baseUrl, body);
  }
}


