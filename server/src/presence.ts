/**
 * Merkt sich, welche Spieler gerade verbunden sind. Ein Platz ist immer
 * Lobby plus Name, gleiche Namen in verschiedenen Lobbys stören sich nicht.
 */
const socketBySeat = new Map<string, string>();
const timers = new Map<string, NodeJS.Timeout>();

const seatKey = (lobbyId: string, username: string) => `${lobbyId}|${username}`;

export const getSocketId = (lobbyId: string, username: string) => socketBySeat.get(seatKey(lobbyId, username));

export const isConnected = (lobbyId: string, username: string) => socketBySeat.has(seatKey(lobbyId, username));

export const lobbyHasConnections = (lobbyId: string) =>
  [...socketBySeat.keys()].some(key => key.startsWith(`${lobbyId}|`));

/** Belegt den Platz und liefert den Socket, der ihn bisher hatte. */
export function connect(lobbyId: string, username: string, socketId: string): string | undefined {
  const key = seatKey(lobbyId, username);
  const previous = socketBySeat.get(key);
  socketBySeat.set(key, socketId);
  clearTimer(key);
  clearTimer(lobbyId);
  return previous === socketId ? undefined : previous;
}

/** Gibt den Platz frei, aber nur wenn er noch zu diesem Socket gehört. */
export function disconnect(lobbyId: string, username: string, socketId: string): boolean {
  const key = seatKey(lobbyId, username);
  if (socketBySeat.get(key) !== socketId) return false;
  socketBySeat.delete(key);
  return true;
}

function clearTimer(key: string) {
  clearTimeout(timers.get(key));
  timers.delete(key);
}

function setTimer(key: string, delayMs: number, action: () => void) {
  clearTimer(key);
  const timer = setTimeout(() => {
    timers.delete(key);
    action();
  }, delayMs);
  timer.unref();
  timers.set(key, timer);
}

/** Wird ausgelöst, wenn der Spieler nicht rechtzeitig zurückkommt. */
export const onStillAway = (lobbyId: string, username: string, delayMs: number, action: () => void) =>
  setTimer(seatKey(lobbyId, username), delayMs, action);

/** Wird ausgelöst, wenn niemand aus der Lobby zurückkommt. */
export const onLobbyDeserted = (lobbyId: string, delayMs: number, action: () => void) =>
  setTimer(lobbyId, delayMs, action);
