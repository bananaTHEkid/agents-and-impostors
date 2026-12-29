/**
 * Merkt sich, welche Spieler gerade verbunden sind und seit wann jemand fehlt.
 * Ein Platz ist immer Lobby plus Name, gleiche Namen in verschiedenen Lobbys
 * stören sich nicht.
 */
interface LobbyPresence {
  sockets: Map<string, string>;
  awaySince: Map<string, number>;
  /** Auf wen die Runde wartet, und seit wann. */
  waiting?: { for: string; since: number };
  timers: Map<TimerName, NodeJS.Timeout>;
}
type TimerName = 'missing' | 'deserted';

const lobbies = new Map<string, LobbyPresence>();

function get(lobbyId: string): LobbyPresence {
  let lobby = lobbies.get(lobbyId);
  if (!lobby) {
    lobby = { sockets: new Map(), awaySince: new Map(), timers: new Map() };
    lobbies.set(lobbyId, lobby);
  }
  return lobby;
}

export const getSocketId = (lobbyId: string, username: string) => lobbies.get(lobbyId)?.sockets.get(username);

export const isConnected = (lobbyId: string, username: string) => !!lobbies.get(lobbyId)?.sockets.has(username);

export const lobbyHasConnections = (lobbyId: string) => !!lobbies.get(lobbyId)?.sockets.size;

/** Belegt den Platz und liefert den Socket, der ihn bisher hatte. */
export function connect(lobbyId: string, username: string, socketId: string): string | undefined {
  const { sockets, awaySince } = get(lobbyId);
  const previous = sockets.get(username);
  sockets.set(username, socketId);
  awaySince.delete(username);
  clearTimer(lobbyId, 'deserted');
  return previous === socketId ? undefined : previous;
}

/** Gibt den Platz frei, aber nur wenn er noch zu diesem Socket gehört. */
export function disconnect(lobbyId: string, username: string, socketId: string): boolean {
  if (getSocketId(lobbyId, username) !== socketId) return false;
  const { sockets, awaySince } = get(lobbyId);
  sockets.delete(username);
  awaySince.set(username, Date.now());
  return true;
}

/** Beginn der Abwesenheit. Nach einem Serverneustart zählt sie ab der ersten Frage. */
export function awaySince(lobbyId: string, username: string): number {
  const lobby = get(lobbyId);
  if (!lobby.awaySince.has(username)) lobby.awaySince.set(username, Date.now());
  return lobby.awaySince.get(username)!;
}

/** Seit wann die Runde genau auf diese Personen wartet. */
export function waitingSince(lobbyId: string, waitingFor: string | null): number {
  const lobby = get(lobbyId);
  if (waitingFor === null) {
    lobby.waiting = undefined;
    return 0;
  }
  if (lobby.waiting?.for !== waitingFor) lobby.waiting = { for: waitingFor, since: Date.now() };
  return lobby.waiting.since;
}

export function clearTimer(lobbyId: string, name: TimerName) {
  const timers = lobbies.get(lobbyId)?.timers;
  clearTimeout(timers?.get(name));
  timers?.delete(name);
}

export function setTimer(lobbyId: string, name: TimerName, delayMs: number, action: () => void) {
  clearTimer(lobbyId, name);
  const timer = setTimeout(action, delayMs);
  timer.unref();
  get(lobbyId).timers.set(name, timer);
}

/** Räumt auf, wenn es die Lobby nicht mehr gibt. */
export function forget(lobbyId: string) {
  clearTimer(lobbyId, 'missing');
  clearTimer(lobbyId, 'deserted');
  lobbies.delete(lobbyId);
}
