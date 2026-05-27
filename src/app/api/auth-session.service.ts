import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { map } from 'rxjs/operators';
import { UserDto } from './models';

const SESSION_STORAGE_KEY = 'auth_user';

@Injectable({
  providedIn: 'root'
})
export class AuthSessionService {
  private readonly userSubject = new BehaviorSubject<UserDto | null>(this.getInitialUser());

  readonly user$ = this.userSubject.asObservable();
  readonly isLoggedIn$ = this.user$.pipe(map((user) => !!user));

  setUser(user: UserDto): void {
    this.userSubject.next(user);
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(user));
  }

  clearUser(): void {
    this.userSubject.next(null);
    localStorage.removeItem(SESSION_STORAGE_KEY);
  }

  getCurrentUser(): UserDto | null {
    return this.userSubject.value;
  }

  private getInitialUser(): UserDto | null {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);

    if (!raw) {
      return null;
    }

    try {
      return JSON.parse(raw) as UserDto;
    } catch {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      return null;
    }
  }
}

