import type { Session } from '@/types';

const SESSION_KEY = 'triple.session';
const NAME_KEY = 'triple.name';

function read(storage: () => Storage, key: string): string | null {
  try {
    return storage().getItem(key);
  } catch {
    return null; // Speicher gesperrt, zum Beispiel im privaten Modus.
  }
}

function write(storage: () => Storage, key: string, value: string | null) {
  try {
    if (value === null) storage().removeItem(key);
    else storage().setItem(key, value);
  } catch {
    // Ohne Speicher klappt nur das Zurückkommen nach dem Neuladen nicht.
  }
}

function parse(raw: string | null): Session | null {
  try {
    const session = JSON.parse(raw ?? 'null');
    return session?.lobbyCode && session.username && session.accessToken ? session : null;
  } catch {
    return null;
  }
}

const tab = () => window.sessionStorage;
const device = () => window.localStorage;

/** Sitzung dieses Fensters. Übersteht das Neuladen. */
export const loadTabSession = () => parse(read(tab, SESSION_KEY));

/** Letzte Sitzung auf diesem Gerät. Übersteht das Schließen des Browsers. */
export const loadDeviceSession = () => parse(read(device, SESSION_KEY));

export function saveSession(session: Session) {
  write(tab, SESSION_KEY, JSON.stringify(session));
  write(device, SESSION_KEY, JSON.stringify(session));
  write(device, NAME_KEY, session.username);
}

export const clearTabSession = () => write(tab, SESSION_KEY, null);

export function clearSession() {
  clearTabSession();
  write(device, SESSION_KEY, null);
}

export const loadName = () => read(device, NAME_KEY) ?? '';

/** Lobby-Code aus einem Einladungslink wie /?code=ABC234. */
export const invitedCode = () => (new URLSearchParams(window.location.search).get('code') ?? '').trim().toUpperCase();

export const inviteLink = (lobbyCode: string) => `${window.location.origin}/?code=${lobbyCode}`;

export const forgetInvite = () => window.history.replaceState(null, '', window.location.pathname);
