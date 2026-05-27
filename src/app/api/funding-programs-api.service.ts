import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { FundingProgramDto } from './models';

interface CreateFundingProgramRequest {
  category: FundingProgramDto['category'];
  name: string;
  url?: string | null;
  createdByUserId: number;
}

@Injectable({
  providedIn: 'root'
})
export class FundingProgramsApiService {
  private readonly baseUrl = `${environment.apiUrl}/api/funding-programs`;

  constructor(private readonly http: HttpClient) {}

  getAll(): Observable<FundingProgramDto[]> {
    return this.http.get<FundingProgramDto[]>(this.baseUrl);
  }

  create(payload: CreateFundingProgramRequest): Observable<FundingProgramDto> {
    const body = {
      category: payload.category,
      name: payload.name.trim(),
      url: payload.url?.trim() || null,
      createdByUserId: payload.createdByUserId
    };

    return this.http.post<FundingProgramDto>(this.baseUrl, body);
  }
}

