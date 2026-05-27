import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { LoginRequest, UserDto } from './models';
import { AuthSessionService } from './auth-session.service';

export interface RegisterRequest {
  email: string;
  fullName: string;
  password: string;
}

export interface RegisterUserDto {
  id: number | string;
  email: string;
  fullName: string;
  role?: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class AuthApiService {
  private readonly loginUrl = `${environment.apiUrl}/api/auth/login`;
  private readonly registerUrl = `${environment.apiUrl}/api/auth/register`;
  private readonly forgotPasswordUrl = `${environment.apiUrl}/api/auth/forgot-password`;
  private readonly resendVerificationUrl = `${environment.apiUrl}/api/auth/resend-verification`;
  private readonly verifyEmailUrl = `${environment.apiUrl}/api/auth/verify-email`;
  private readonly resetPasswordUrl = `${environment.apiUrl}/api/auth/reset-password`;
  private readonly requestPasswordChangeUrl = `${environment.apiUrl}/api/auth/request-password-change`;
  private readonly confirmPasswordChangeUrl = `${environment.apiUrl}/api/auth/confirm-password-change`;
  private readonly changePasswordUrl = `${environment.apiUrl}/api/auth/change-password`;

  constructor(
    private readonly http: HttpClient,
    private readonly authSession: AuthSessionService
  ) {}

  login(email: string, password: string): Observable<UserDto>;
  login(req: LoginRequest): Observable<UserDto>;
  login(emailOrReq: string | LoginRequest, password?: string): Observable<UserDto> {
    const req: LoginRequest = typeof emailOrReq === 'string'
      ? { email: emailOrReq, password: password ?? '' }
      : emailOrReq;

    return this.http.post<UserDto>(this.loginUrl, req).pipe(
      tap((user) => this.authSession.setUser(this.normalizeUser(user)))
    );
  }

  register(email: string, fullName: string, password: string): Observable<RegisterUserDto> {
    const req: RegisterRequest = { email, fullName, password };
    return this.http.post<RegisterUserDto>(this.registerUrl, req);
  }

  forgotPassword(email: string): Observable<void> {
    return this.http.post<void>(this.forgotPasswordUrl, { email });
  }

  resendVerificationEmail(email: string): Observable<void> {
    return this.http.post<void>(this.resendVerificationUrl, { email });
  }

  verifyEmail(token: string): Observable<void> {
    const safeToken = encodeURIComponent(token);
    return this.http.get<void>(`${this.verifyEmailUrl}?token=${safeToken}`);
  }

  resetPassword(token: string, newPassword: string): Observable<void> {
    return this.http.post<void>(this.resetPasswordUrl, { token, newPassword });
  }

  requestPasswordChange(payload: { userId?: number; email?: string }): Observable<void> {
    return this.http.post<void>(this.requestPasswordChangeUrl, payload);
  }

  confirmPasswordChange(token: string): Observable<void> {
    const safeToken = encodeURIComponent(token);
    return this.http.get<void>(`${this.confirmPasswordChangeUrl}?token=${safeToken}`);
  }

  changePassword(token: string, newPassword: string): Observable<void> {
    return this.http.post<void>(this.changePasswordUrl, { token, newPassword });
  }

  currentUser(): UserDto | null {
    return this.authSession.getCurrentUser();
  }

  isLoggedIn(): boolean {
    return !!this.currentUser();
  }

  getIsAdmin(): boolean {
    return (this.currentUser()?.role ?? '').toUpperCase() === 'ADMIN';
  }

  setCurrentUser(user: UserDto): void {
    this.authSession.setUser(this.normalizeUser(user));
  }

  logout(): void {
    this.authSession.clearUser();
  }

  private normalizeUser(user: UserDto): UserDto {
    const fullName = user.fullName ?? user.name ?? '';
    const normalizedRole = (user.role ?? '').toUpperCase() === 'ADMIN' ? 'ADMIN' : 'USER';
    return {
      ...user,
      fullName,
      name: fullName,
      role: normalizedRole
    };
  }
}

