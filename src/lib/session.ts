// Browser storage for the server-issued session token (24h, HMAC-signed
// by the Express API). Kept in one place so contexts and services agree.
const TOKEN_KEY = 'polo_energy_radio_session';

export function getSessionToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setSessionToken(token: string | null): void {
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Storage unavailable; session simply will not persist.
  }
}

export function sessionAuthHeaders(): Record<string, string> {
  const token = getSessionToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}
