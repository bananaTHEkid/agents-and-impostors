import { randomInt, randomUUID } from 'crypto';
import { Database } from 'sqlite';
import { GAME_CONFIG, OPERATIONS } from '../game-logic/config';
import { applyTeamChanges, assignTeamsAndOperations, Assignment, calculateResults } from '../game-logic/gameService';
import { ClientState, GameError, GamePhase, LobbyRow, OperationInfo, PlayerRow, Team } from '../game-logic/types';
import { USERNAME_HINT, normalizeLobbyCode, normalizeUsername, validateUsername } from '../utils/validators';

/**
 * Alle Spielaktionen. Jede Funktion erwartet, dass sie innerhalb von
 * withTransaction läuft, und wirft GameError mit einer anzeigbaren Meldung.
 */

// Ohne leicht verwechselbare Zeichen wie 0/O und 1/I.
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const generateLobbyCode = () =>
  Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');

const sameName = (a: string, b: string) => a.toLocaleLowerCase('de') === b.toLocaleLowerCase('de');

const parseInfo = (player: PlayerRow): OperationInfo => (player.operation_info ? JSON.parse(player.operation_info) : {});

const toAssignment = (player: PlayerRow): Assignment => ({
  username: player.username,
  team: player.team as Team,
  operation: player.operation!,
  info: parseInfo(player),
});

export const findLobby = (db: Database, code: unknown): Promise<LobbyRow | undefined> =>
  db.get('SELECT * FROM lobbies WHERE lobby_code = ?', [normalizeLobbyCode(code)]);

export async function getLobby(db: Database, lobbyId: string): Promise<LobbyRow> {
  const lobby: LobbyRow | undefined = await db.get('SELECT * FROM lobbies WHERE id = ?', [lobbyId]);
  if (!lobby) throw new GameError('Diese Lobby gibt es nicht mehr.');
  return lobby;
}

export const getPlayers = (db: Database, lobbyId: string): Promise<PlayerRow[]> =>
  db.all('SELECT * FROM players WHERE lobby_id = ? ORDER BY id', [lobbyId]);

async function getVotes(db: Database, lobbyId: string): Promise<Record<string, string>> {
  const rows: Array<{ voter: string; target: string }> = await db.all('SELECT voter, target FROM votes WHERE lobby_id = ?', [lobbyId]);
  return Object.fromEntries(rows.map(({ voter, target }) => [voter, target]));
}

/** Der Ersteller ist Host. Solange er weg ist, übernimmt der Nächste in der Liste. */
export function getHost(lobby: LobbyRow, players: PlayerRow[]): string {
  const present = players.filter(player => !player.absent);
  const owner = present.find(player => player.username === lobby.host_username);
  return (owner ?? present[0])?.username ?? lobby.host_username;
}

const setPhase = (db: Database, lobbyId: string, status: LobbyRow['status'], phase: GamePhase) =>
  db.run('UPDATE lobbies SET status = ?, phase = ? WHERE id = ?', [status, phase, lobbyId]);

async function addPlayer(db: Database, lobbyId: string, username: string) {
  await db.run('INSERT INTO players (username, lobby_id) VALUES (?, ?)', [username, lobbyId]);
}

function requireValidName(rawUsername: unknown): string {
  const username = normalizeUsername(rawUsername);
  if (!validateUsername(username)) throw new GameError(USERNAME_HINT);
  return username;
}

export async function createLobby(db: Database, rawUsername: unknown) {
  const username = requireValidName(rawUsername);
  let lobbyCode = generateLobbyCode();
  while (await findLobby(db, lobbyCode)) lobbyCode = generateLobbyCode();
  const lobbyId = randomUUID();
  await db.run(
    "INSERT INTO lobbies (id, lobby_code, status, phase, host_username) VALUES (?, ?, 'waiting', ?, ?)",
    [lobbyId, lobbyCode, GamePhase.WAITING, username]
  );
  await addPlayer(db, lobbyId, username);
  return { lobbyId, lobbyCode, username };
}

/**
 * Tritt der Lobby bei oder kehrt an den eigenen Platz zurück. Ein belegter
 * Platz gehört nur dem, der sich dafür ausweisen kann.
 */
export async function joinLobby(
  db: Database,
  code: unknown,
  rawUsername: unknown,
  ownsSeat: (lobbyId: string, username: string) => boolean
) {
  const username = requireValidName(rawUsername);
  const lobby = await findLobby(db, code);
  if (!lobby) throw new GameError('Diese Lobby gibt es nicht. Prüfe den Code.');

  const players = await getPlayers(db, lobby.id);
  const seat = players.find(player => sameName(player.username, username));
  if (seat) {
    if (!ownsSeat(lobby.id, seat.username)) {
      throw new GameError(`In dieser Lobby heißt schon jemand ${seat.username}. Nimm einen anderen Namen.`);
    }
    await db.run('UPDATE players SET absent = 0 WHERE id = ?', [seat.id]);
    return { lobbyId: lobby.id, lobbyCode: lobby.lobby_code, username: seat.username };
  }

  if (lobby.phase !== GamePhase.WAITING) {
    throw new GameError('Hier läuft gerade eine Runde. Versuche es noch einmal, sobald sie vorbei ist.');
  }
  if (players.length >= GAME_CONFIG.MAX_PLAYERS) {
    throw new GameError(`Diese Lobby ist voll. Es passen höchstens ${GAME_CONFIG.MAX_PLAYERS} Spieler hinein.`);
  }
  await addPlayer(db, lobby.id, username);
  return { lobbyId: lobby.id, lobbyCode: lobby.lobby_code, username };
}

export async function deleteLobby(db: Database, lobbyId: string) {
  await db.run('DELETE FROM votes WHERE lobby_id = ?', [lobbyId]);
  await db.run('DELETE FROM players WHERE lobby_id = ?', [lobbyId]);
  await db.run('DELETE FROM lobbies WHERE id = ?', [lobbyId]);
}

/**
 * Während einer Runde bleibt der Platz bestehen, damit die Rollen der anderen
 * weiter stimmen. Das Spiel wartet aber nicht mehr auf diese Person.
 */
export async function leaveLobby(db: Database, lobbyId: string, username: string) {
  const lobby = await getLobby(db, lobbyId);
  if (lobby.status === 'playing') {
    await markAbsent(db, lobbyId, username);
    return;
  }
  await db.run('DELETE FROM players WHERE lobby_id = ? AND username = ?', [lobbyId, username]);
  if (!(await getPlayers(db, lobbyId)).length) await deleteLobby(db, lobbyId);
}

export async function markAbsent(db: Database, lobbyId: string, username: string) {
  await db.run('UPDATE players SET absent = 1 WHERE lobby_id = ? AND username = ?', [lobbyId, username]);
  await advance(db, lobbyId);
}

async function requireHost(db: Database, lobby: LobbyRow, username: string) {
  if (getHost(lobby, await getPlayers(db, lobby.id)) !== username) throw new GameError('Das kann nur der Host.');
}

export async function startGame(db: Database, lobbyId: string, username: string) {
  const lobby = await getLobby(db, lobbyId);
  if (lobby.phase !== GamePhase.WAITING) return; // Doppelt getippt, die Runde läuft schon.
  await requireHost(db, lobby, username);

  await db.run('DELETE FROM players WHERE lobby_id = ? AND absent = 1', [lobbyId]);
  const players = await getPlayers(db, lobbyId);
  if (players.length < GAME_CONFIG.MIN_PLAYERS) {
    throw new GameError(`Ihr braucht mindestens ${GAME_CONFIG.MIN_PLAYERS} Spieler, die da sind.`);
  }
  for (const { username: name, team, operation, info } of assignTeamsAndOperations(players.map(player => player.username))) {
    await db.run(
      'UPDATE players SET team = ?, operation = ?, operation_info = ?, operation_accepted = 0 WHERE lobby_id = ? AND username = ?',
      [team, operation, JSON.stringify(info), lobbyId, name]
    );
  }
  await setPhase(db, lobbyId, 'playing', GamePhase.OPERATION_ASSIGNMENT);
}

export async function submitOperation(db: Database, lobbyId: string, username: string, rawTargets: unknown) {
  const lobby = await getLobby(db, lobbyId);
  const players = await getPlayers(db, lobbyId);
  const self = players.find(player => player.username === username);
  if (!self || self.operation_accepted) return; // Doppelt getippt.
  if (lobby.phase !== GamePhase.OPERATION_ASSIGNMENT) throw new GameError('Die Operationen sind schon vorbei.');

  const operation = OPERATIONS[self.operation!];
  const info = parseInfo(self);
  if (operation.targetCount) {
    const targets = Array.isArray(rawTargets) ? [...new Set(rawTargets)] : [];
    const valid = targets.length === operation.targetCount
      && targets.every(target => target !== username && players.some(player => player.username === target));
    if (!valid) throw new GameError(operation.targetCount === 1 ? 'Wähle eine andere Person aus.' : 'Wähle zwei andere Personen aus.');

    const teams = Object.fromEntries(players.map(player => [player.username, player.team as Team]));
    const { message, note } = operation.resolve!(username, targets, teams);
    Object.assign(info, { message, targets });
    if (note) {
      const target = players.find(player => player.username === targets[0])!;
      const targetInfo = parseInfo(target);
      targetInfo.notes = [...(targetInfo.notes ?? []), note];
      await db.run('UPDATE players SET operation_info = ? WHERE id = ?', [JSON.stringify(targetInfo), target.id]);
    }
  }
  await db.run('UPDATE players SET operation_info = ?, operation_accepted = 1 WHERE id = ?', [JSON.stringify(info), self.id]);
  await advance(db, lobbyId);
}

export async function submitVote(db: Database, lobbyId: string, username: string, target: unknown) {
  const lobby = await getLobby(db, lobbyId);
  if ((await getVotes(db, lobbyId))[username]) return; // Doppelt getippt.
  if (lobby.phase !== GamePhase.VOTING) throw new GameError('Gerade wird nicht abgestimmt.');
  const players = await getPlayers(db, lobbyId);
  if (target === username || !players.some(player => player.username === target)) {
    throw new GameError('Wähle eine andere Person aus.');
  }
  await db.run('INSERT INTO votes (lobby_id, voter, target) VALUES (?, ?, ?)', [lobbyId, username, target]);
  await advance(db, lobbyId);
}

/**
 * Wer gerade nicht verbunden ist und worauf sich die Geduld bezieht.
 *
 * In einer Runde zählt die Zeit erst, wenn nur noch Abwesende fehlen. Sonst
 * würde eine Abstimmung mit der ersten Stimme enden, nur weil beim Reden alle
 * Handys gesperrt sind.
 */
export async function findMissing(db: Database, lobbyId: string, isConnected: (username: string) => boolean) {
  const lobby = await getLobby(db, lobbyId);
  const present = (await getPlayers(db, lobbyId)).filter(player => !player.absent);
  const away = present.filter(player => !isConnected(player.username)).map(player => player.username);
  if (lobby.status !== 'playing') return { missing: away, waitingFor: null, mostAreDone: true };

  const votes = await getVotes(db, lobbyId);
  const isDone = (player: PlayerRow) => (lobby.phase === GamePhase.VOTING ? !!votes[player.username] : !!player.operation_accepted);
  const done = present.filter(isDone);
  const missing = present.filter(player => !isDone(player)).map(player => player.username);
  const someoneWaits = done.some(player => isConnected(player.username));
  if (!someoneWaits || !missing.every(name => away.includes(name))) return { missing: [], waitingFor: null, mostAreDone: true };
  return {
    missing,
    waitingFor: `${lobby.phase}: ${missing.join('|')}`,
    mostAreDone: done.length * 2 > present.length,
  };
}

/** Geht zur nächsten Phase, sobald alle Anwesenden fertig sind. */
async function advance(db: Database, lobbyId: string) {
  const lobby = await getLobby(db, lobbyId);
  const players = await getPlayers(db, lobbyId);
  const present = players.filter(player => !player.absent);
  if (!present.length) return;

  if (lobby.phase === GamePhase.OPERATION_ASSIGNMENT && present.every(player => player.operation_accepted)) {
    await setPhase(db, lobbyId, 'playing', GamePhase.VOTING);
  } else if (lobby.phase === GamePhase.VOTING) {
    const votes = await getVotes(db, lobbyId);
    if (!present.every(player => votes[player.username])) return;
    const results = calculateResults(players.map(toAssignment), votes);
    await db.run('UPDATE lobbies SET results = ? WHERE id = ?', [JSON.stringify(results), lobbyId]);
    await setPhase(db, lobbyId, 'completed', GamePhase.COMPLETED);
  }
}

export async function returnToLobby(db: Database, lobbyId: string, username: string) {
  const lobby = await getLobby(db, lobbyId);
  if (lobby.phase === GamePhase.WAITING) return; // Doppelt getippt.
  if (lobby.phase !== GamePhase.COMPLETED) throw new GameError('Die Runde läuft noch.');
  await requireHost(db, lobby, username);

  await db.run('DELETE FROM votes WHERE lobby_id = ?', [lobbyId]);
  await db.run('DELETE FROM players WHERE lobby_id = ? AND absent = 1', [lobbyId]);
  await db.run(
    "UPDATE players SET team = '', operation = NULL, operation_info = NULL, operation_accepted = 0 WHERE lobby_id = ?",
    [lobbyId]
  );
  await db.run('UPDATE lobbies SET results = NULL WHERE id = ?', [lobbyId]);
  await setPhase(db, lobbyId, 'waiting', GamePhase.WAITING);
}

/** Baut für einen Spieler genau das zusammen, was er sehen darf. */
export async function buildStates(
  db: Database,
  lobbyId: string,
  isConnected: (username: string) => boolean
): Promise<ClientState[]> {
  const lobby = await getLobby(db, lobbyId);
  const players = await getPlayers(db, lobbyId);
  const votes = await getVotes(db, lobbyId);
  const host = getHost(lobby, players);
  const inRound = lobby.phase !== GamePhase.WAITING;
  const teams = inRound ? applyTeamChanges(players.map(toAssignment)) : {};

  const publicPlayers = players.map(player => ({
    username: player.username,
    isHost: player.username === host,
    connected: isConnected(player.username),
    absent: !!player.absent,
    done: lobby.phase === GamePhase.VOTING ? !!votes[player.username] : inRound && !!player.operation_accepted,
    operation: player.operation && (OPERATIONS[player.operation].hidden ? 'hidden' : player.operation),
  }));

  return players.map(player => {
    const info = parseInfo(player);
    const hasMovedSecretly = player.operation === 'spy transfer' && !!info.targets?.length;
    const isOver = lobby.phase === GamePhase.COMPLETED;
    return {
      lobbyCode: lobby.lobby_code,
      phase: lobby.phase,
      players: publicPlayers,
      me: {
        username: player.username,
        isHost: player.username === host,
        team: !inRound ? null : hasMovedSecretly && !isOver ? 'unknown' : teams[player.username],
        operation: player.operation && inRound
          ? {
              name: player.operation,
              message: info.message ?? '',
              targetCount: OPERATIONS[player.operation].targetCount,
              targets: info.targets ?? [],
              done: !!player.operation_accepted,
            }
          : null,
        vote: votes[player.username] ?? null,
        notes: info.notes ?? [],
      },
      results: lobby.results ? JSON.parse(lobby.results) : null,
    };
  });
}
