import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import { getDB, withTransaction } from './db/db';
import { GameError } from './game-logic/types';
import * as lobbyService from './lobby-manager/lobbyService';
import * as presence from './presence';
import { allowedOrigins } from './utils/origins';
import { generateLobbyToken, verifyLobbyToken } from './utils/auth';

/** So lange wartet eine Runde auf jemanden, der die Verbindung verloren hat. */
const AWAY_AFTER_MS = Number(process.env.AWAY_AFTER_MS) || 60_000;
/** So lange bleibt eine Lobby bestehen, in der niemand mehr verbunden ist. */
const DESERTED_AFTER_MS = Number(process.env.DESERTED_AFTER_MS) || 15 * 60_000;

interface Seat { lobbyId: string; username: string }
type Reply = (response: Record<string, unknown>) => void;

let io: Server;

/** Schickt jedem verbundenen Spieler seinen vollständigen, aktuellen Zustand. */
async function broadcast(lobbyId: string) {
  await withTransaction(async db => {
    if (!(await db.get('SELECT id FROM lobbies WHERE id = ?', [lobbyId]))) return;
    const states = await lobbyService.buildStates(db, lobbyId, name => presence.isConnected(lobbyId, name));
    for (const state of states) {
      const socketId = presence.getSocketId(lobbyId, state.me.username);
      if (socketId) io.to(socketId).emit('state', state);
    }
  });
}

const logFailure = (error: unknown) => console.error('Hintergrundaktion fehlgeschlagen:', error);

/** Startet die Fristen für einen Platz, an dem gerade niemand verbunden ist. */
export function watchAbsence({ lobbyId, username }: Seat) {
  presence.onStillAway(lobbyId, username, AWAY_AFTER_MS, () => {
    withTransaction(async db => {
      if (presence.isConnected(lobbyId, username)) return;
      if (await db.get('SELECT id FROM lobbies WHERE id = ?', [lobbyId])) await lobbyService.markAbsent(db, lobbyId, username);
    }).then(() => broadcast(lobbyId)).catch(logFailure);
  });
  if (presence.lobbyHasConnections(lobbyId)) return;
  presence.onLobbyDeserted(lobbyId, DESERTED_AFTER_MS, () => {
    withTransaction(async db => {
      if (!presence.lobbyHasConnections(lobbyId)) await lobbyService.deleteLobby(db, lobbyId);
    }).catch(logFailure);
  });
}

/** Nach einem Serverneustart ist zunächst niemand verbunden. */
async function watchExistingLobbies() {
  const seats: Seat[] = await getDB().all('SELECT lobby_id AS lobbyId, username FROM players');
  seats.forEach(watchAbsence);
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
          if (lobbyId) await broadcast(lobbyId);
        } catch (error) {
          if (!(error instanceof GameError)) console.error(`Fehler bei ${event}:`, error);
          answer({
            success: false,
            error: error instanceof GameError ? error.message : 'Das hat nicht geklappt. Versuche es noch einmal.',
          });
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
      if (left && presence.disconnect(left.lobbyId, left.username, socket.id)) watchAbsence(left);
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
      if (lobbyId) broadcast(lobbyId).catch(logFailure);
    });
  });

  await watchExistingLobbies();
  return io;
}
