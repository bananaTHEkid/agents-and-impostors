import { Server as HttpServer } from 'http';
import { Database } from 'sqlite';
import { Server, Socket } from 'socket.io';
import { getDB, withTransaction } from './db/db';
import { GameError } from './game-logic/types';
import * as lobbyService from './lobby-manager/lobbyService';
import * as presence from './presence';
import { allowedOrigins } from './utils/origins';
import { generateLobbyToken, verifyLobbyToken } from './utils/auth';

/** So lange wartet das Spiel auf jemanden, der die Verbindung verloren hat. */
const AWAY_AFTER_MS = Number(process.env.AWAY_AFTER_MS) || 60_000;
/** Fehlen die meisten, reden sie wohl noch bei gesperrtem Handy. Dann wartet die Runde länger. */
const MOST_AWAY_AFTER_MS = 10 * AWAY_AFTER_MS;
/** So lange bleibt eine Lobby bestehen, in der niemand mehr verbunden ist. */
const DESERTED_AFTER_MS = Number(process.env.DESERTED_AFTER_MS) || 2 * 60 * 60_000;

interface Seat { lobbyId: string; username: string }
type Reply = (response: Record<string, unknown>) => void;

let io: Server;

const logFailure = (error: unknown) => console.error('Hintergrundaktion fehlgeschlagen:', error);

/** Überspringt, wer zu lange fehlt, und merkt vor, wann wieder nachzusehen ist. */
async function skipMissing(db: Database, lobbyId: string) {
  presence.clearTimer(lobbyId, 'missing');
  for (;;) {
    const { missing, waitingFor, mostAreDone } =
      await lobbyService.findMissing(db, lobbyId, name => presence.isConnected(lobbyId, name));
    const waitingSince = presence.waitingSince(lobbyId, waitingFor);
    if (!missing.length) return;

    const patience = mostAreDone ? AWAY_AFTER_MS : MOST_AWAY_AFTER_MS;
    const wait = (name: string) => Math.max(presence.awaySince(lobbyId, name), waitingSince) + patience - Date.now();
    const overdue = missing.filter(name => wait(name) <= 0);
    if (!overdue.length) {
      presence.setTimer(lobbyId, 'missing', Math.min(...missing.map(wait)), () => { update(lobbyId).catch(logFailure); });
      return;
    }
    // Danach kann eine neue Phase laufen, deshalb von vorn prüfen.
    for (const name of overdue) await lobbyService.markAbsent(db, lobbyId, name);
  }
}

/** Bringt die Lobby auf den neuesten Stand und schickt jedem Spieler seinen vollständigen Zustand. */
async function update(lobbyId: string) {
  await withTransaction(async db => {
    if (!(await db.get('SELECT id FROM lobbies WHERE id = ?', [lobbyId]))) {
      presence.forget(lobbyId);
      return;
    }
    await skipMissing(db, lobbyId);
    const states = await lobbyService.buildStates(db, lobbyId, name => presence.isConnected(lobbyId, name));
    for (const state of states) {
      const socketId = presence.getSocketId(lobbyId, state.me.username);
      if (socketId) io.to(socketId).emit('state', state);
    }
  });
}

/** Löscht die Lobby, wenn lange niemand zurückkommt. */
export function watchDeserted(lobbyId: string) {
  if (presence.lobbyHasConnections(lobbyId)) return;
  presence.setTimer(lobbyId, 'deserted', DESERTED_AFTER_MS, () => {
    withTransaction(async db => {
      if (presence.lobbyHasConnections(lobbyId)) return;
      await lobbyService.deleteLobby(db, lobbyId);
      presence.forget(lobbyId);
    }).catch(logFailure);
  });
}

/** Nach einem Serverneustart ist zunächst niemand verbunden. */
async function watchExistingLobbies() {
  const lobbies: { id: string }[] = await getDB().all('SELECT id FROM lobbies');
  for (const { id } of lobbies) {
    watchDeserted(id);
    await update(id);
  }
}

export async function setupSocket(server: HttpServer) {
  io = new Server(server, {
    cors: { origin: allowedOrigins, methods: ['GET', 'POST'], credentials: true },
    // Handys melden sich beim Sperren nicht ab. Kurze Abstände zeigen schnell, wer weg ist.
    pingInterval: 10_000,
    pingTimeout: 8_000,
  });

  io.on('connection', (socket: Socket) => {
    let seat: Seat | null = null;

    /** Führt eine Aktion aus, antwortet dem Aufrufer und informiert danach alle. */
    const on = (event: string, action: (data: any) => Promise<Record<string, unknown> | void>) => {
      socket.on(event, async (data: unknown, reply?: Reply) => {
        const answer: Reply = typeof reply === 'function' ? reply : () => undefined;
        const lobbyBefore = seat?.lobbyId;
        try {
          answer({ success: true, ...(await action(data ?? {})) });
          const lobbyId = seat?.lobbyId ?? lobbyBefore;
          if (lobbyId) await update(lobbyId);
        } catch (error) {
          if (error instanceof GameError) {
            answer({ success: false, error: error.message });
          } else {
            console.error(`Fehler bei ${event}:`, error);
            answer({ success: false, temporary: true, error: 'Das hat nicht geklappt. Versuche es noch einmal.' });
          }
        }
      });
    };

    const requireSeat = (): Seat => {
      if (!seat) throw new GameError('Du bist gerade in keiner Lobby.');
      if (presence.getSocketId(seat.lobbyId, seat.username) !== socket.id) {
        throw new GameError('Du spielst schon in einem anderen Fenster weiter.');
      }
      return seat;
    };

    const releaseSeat = () => {
      const left = seat;
      seat = null;
      if (left && presence.disconnect(left.lobbyId, left.username, socket.id)) watchDeserted(left.lobbyId);
    };

    on('join-lobby', async ({ username, lobbyCode, accessToken }) => {
      const joined = await withTransaction(db => lobbyService.joinLobby(
        db, lobbyCode, username,
        (lobbyId, name) => verifyLobbyToken(accessToken, lobbyId, name)
      ));
      if (seat?.lobbyId !== joined.lobbyId || seat.username !== joined.username) releaseSeat();
      seat = { lobbyId: joined.lobbyId, username: joined.username };
      const previous = presence.connect(joined.lobbyId, joined.username, socket.id);
      if (previous) io.to(previous).emit('replaced');
      return {
        lobbyCode: joined.lobbyCode,
        username: joined.username,
        accessToken: generateLobbyToken(joined.lobbyId, joined.username, joined.lobbyCode),
      };
    });

    on('start-game', async () => {
      const { lobbyId, username } = requireSeat();
      await withTransaction(db => lobbyService.startGame(db, lobbyId, username));
    });

    on('submit-operation', async ({ targets }) => {
      const { lobbyId, username } = requireSeat();
      await withTransaction(db => lobbyService.submitOperation(db, lobbyId, username, targets));
    });

    on('submit-vote', async ({ target }) => {
      const { lobbyId, username } = requireSeat();
      await withTransaction(db => lobbyService.submitVote(db, lobbyId, username, target));
    });

    on('return-to-lobby', async () => {
      const { lobbyId, username } = requireSeat();
      await withTransaction(db => lobbyService.returnToLobby(db, lobbyId, username));
    });

    on('leave-lobby', async () => {
      const { lobbyId, username } = requireSeat();
      await withTransaction(db => lobbyService.leaveLobby(db, lobbyId, username));
      releaseSeat();
    });

    // Fragt nach, ob die Verbindung noch steht, zum Beispiel nach dem Entsperren.
    on('sync', async () => { requireSeat(); });

    socket.on('disconnect', () => {
      const lobbyId = seat?.lobbyId;
      releaseSeat();
      if (lobbyId) update(lobbyId).catch(logFailure);
    });
  });

  await watchExistingLobbies();
  return io;
}
