export const PASSWORD_CHANGE_CONFIRMED_KEY = 'passwordChangeConfirmed';
export const PASSWORD_CHANGE_TOKEN_KEY = 'passwordChangeToken';

export function setPasswordChangeState(token: string): void {
  localStorage.setItem(PASSWORD_CHANGE_CONFIRMED_KEY, 'true');
  localStorage.setItem(PASSWORD_CHANGE_TOKEN_KEY, token);
}

export function isPasswordChangeConfirmed(): boolean {
  return localStorage.getItem(PASSWORD_CHANGE_CONFIRMED_KEY) === 'true';
}

export function getPasswordChangeToken(): string | null {
  return localStorage.getItem(PASSWORD_CHANGE_TOKEN_KEY);
}

export function clearPasswordChangeState(): void {
  localStorage.removeItem(PASSWORD_CHANGE_CONFIRMED_KEY);
  localStorage.removeItem(PASSWORD_CHANGE_TOKEN_KEY);
}
