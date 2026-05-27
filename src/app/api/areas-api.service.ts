import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { Area } from './models';

@Injectable({
  providedIn: 'root'
})
export class AreasApiService {
  private readonly areasUrl = `${environment.apiUrl}/api/areas`;

  constructor(private readonly http: HttpClient) {}

  getAreas(): Observable<Area[]> {
    return this.http.get<Area[]>(this.areasUrl);
  }
}

