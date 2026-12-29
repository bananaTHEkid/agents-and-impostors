import express, { Application, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { getDB, withTransaction } from './db/db';
import { GameError } from './game-logic/types';
import * as lobbyService from './lobby-manager/lobbyService';
import { watchAbsence } from './socket';
import { generateLobbyToken } from './utils/auth';
import { allowedOrigins } from './utils/origins';

export const app: Application = express();

// Middleware
app.use(express.json());

// Express CORS middleware using the same allowed origins list.
app.use(cors({ origin: allowedOrigins, credentials: true }));
// Security headers
app.use(helmet());
// Basic rate limiting for public endpoints
app.use(rateLimit({ windowMs: 60 * 1000, max: 300 }));

app.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({ status: 'ok' });
});

// Development-only debug endpoints
if (process.env.NODE_ENV === 'development') {
  app.get('/debug/lobbies', (async (req: Request, res: Response) => {
    try {
      const db = getDB();
      const lobbies = await db.all('SELECT id, lobby_code, status, phase FROM lobbies');
      for (const l of lobbies) {
        const players = await db.all('SELECT username FROM players WHERE lobby_id = ?', [l.id]);
        l.players = players.map((p: any) => p.username);
      }
      res.json({ success: true, lobbies });
    } catch (err) {
      console.error('Fehler beim Abrufen der Debug-Lobbies:', err);
      res.status(500).json({ success: false, error: 'Failed to fetch lobbies' });
    }
  }) as express.RequestHandler);

  app.post('/debug/reset-db', async (req: Request, res: Response) => {
    try {
      const db = getDB();
      await db.run('DELETE FROM votes');
      await db.run('DELETE FROM players');
      await db.run('DELETE FROM lobbies');
      console.log('Debug: Datenbank über /debug/reset-db zurückgesetzt');
      res.json({ success: true });
    } catch (err) {
      console.error('Fehler beim Zurücksetzen der Datenbank:', err);
      res.status(500).json({ success: false, error: 'Failed to reset database' });
    }
  });
}

// Lobby creation endpoint (kept simple here)
app.post('/create-lobby', async (req: Request, res: Response): Promise<void> => {
  try {
    const { lobbyId, lobbyCode, username } = await withTransaction(db => lobbyService.createLobby(db, req.body?.username));
    // Der Ersteller verbindet sich gleich danach. Tut er es nicht, räumt die Frist auf.
    watchAbsence({ lobbyId, username });
    res.json({ lobbyCode, username, accessToken: generateLobbyToken(lobbyId, username, lobbyCode) });
  } catch (error) {
    if (error instanceof GameError) {
      res.status(400).json({ error: error.message });
      return;
    }
    console.error('Fehler beim Erstellen der Lobby:', error);
    res.status(500).json({ error: 'Die Lobby konnte nicht erstellt werden. Versuche es noch einmal.' });
  }
});

export default app;
