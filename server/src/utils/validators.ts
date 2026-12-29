/** Buchstaben (auch Umlaute), Ziffern, Leerzeichen, Punkt, Binde- und Unterstrich. */
const USERNAME_PATTERN = new RegExp('^[\\p{L}\\p{N} ._-]{2,20}$', 'u');

export const USERNAME_HINT = 'Dein Name braucht 2 bis 20 Zeichen: Buchstaben, Zahlen, Leerzeichen, Punkt oder Bindestrich.';

/** Vereinheitlicht Leerzeichen und Umlaute, damit derselbe Name immer gleich aussieht. */
export const normalizeUsername = (username: unknown): string =>
  typeof username === 'string' ? username.normalize('NFC').trim().replace(/\s+/g, ' ') : '';

export const validateUsername = (username: string): boolean =>
  USERNAME_PATTERN.test(username) && new RegExp('[\\p{L}\\p{N}]', 'u').test(username);

export const normalizeLobbyCode = (code: unknown): string =>
  typeof code === 'string' ? code.trim().toUpperCase() : '';
