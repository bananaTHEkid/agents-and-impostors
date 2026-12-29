import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { isAxiosError } from 'axios';
import type { Socket } from 'socket.io-client';
import { SocketContext } from '@/contexts/SocketContext';
import apiClient from '@/services/api';
import { clearSession, clearTabSession, forgetInvite, invitedCode, loadTabSession, saveSession } from '@/session';
import { GamePhase, type GameState, type Session } from '@/types';

interface Reply {
  success: boolean;
  error?: string;
  /** Störung auf dem Server, der Platz kann noch da sein. */
  temporary?: boolean;
  lobbyCode?: string;
  username?: string;
  accessToken?: string;
}

const NO_ANSWER = 'Der Server antwortet gerade nicht. Versuche es gleich noch einmal.';

/** Schickt eine Aktion und wartet auf die Antwort. Liefert null, wenn keine kommt. */
const request = (socket: Socket, event: string, data: object = {}, timeoutMs = 8000) =>
  new Promise<Reply | null>(resolve => {
    const timer = setTimeout(() => resolve(null), timeoutMs);
    socket.emit(event, data, (reply: Reply) => {
      clearTimeout(timer);
      resolve(reply);
    });
  });

/** Sitzung dieses Fensters, außer jemand öffnet gerade die Einladung in eine andere Lobby. */
function initialSession(): Session | null {
  const session = loadTabSession();
  const code = invitedCode();
  return session && (!code || code === session.lobbyCode) ? session : null;
}

/**
 * Hält die Verbindung zum eigenen Platz im Spiel. Der Server schickt immer den
 * vollständigen Zustand, deshalb reicht nach jeder Unterbrechung ein erneuter Beitritt.
 */
export function useGame() {
  const { socket, isConnected } = useContext(SocketContext);
  const [session, setSession] = useState<Session | null>(initialSession);
  const [state, setState] = useState<GameState | null>(null);
  const [error, setError] = useState('');
  const [replaced, setReplaced] = useState(false);
  const seatedOn = useRef<string | undefined>(undefined);
  const sessionRef = useRef(session);

  const updateSession = useCallback((next: Session | null) => {
    sessionRef.current = next;
    setSession(next);
    if (next) saveSession(next);
    else setState(null);
  }, []);

  const enter = useCallback(async (seat: { lobbyCode: string; username: string; accessToken?: string }) => {
    if (!socket) return;
    setError('');
    const connection = socket.id;
    const reply = await request(socket, 'join-lobby', seat);
    if (reply?.success) {
      seatedOn.current = connection;
      updateSession({ lobbyCode: reply.lobbyCode!, username: reply.username!, accessToken: reply.accessToken! });
      forgetInvite();
    } else if (reply && !reply.temporary) {
      // Den Platz gibt es nicht mehr.
      if (seat.accessToken) clearSession();
      updateSession(null);
      setError(reply.error ?? NO_ANSWER);
    } else {
      setError(reply?.error ?? NO_ANSWER);
    }
  }, [socket, updateSession]);

  useEffect(() => {
    if (!socket) return;
    const onState = (next: GameState) => {
      const seat = sessionRef.current;
      // Nach dem Verlassen kann noch ein letzter Zustand unterwegs sein.
      if (seat?.lobbyCode === next.lobbyCode && seat.username === next.me.username) setState(next);
    };
    const onReplaced = () => {
      setReplaced(true);
      setState(null);
    };
    socket.on('state', onState);
    socket.on('replaced', onReplaced);
    return () => {
      socket.off('state', onState);
      socket.off('replaced', onReplaced);
    };
  }, [socket]);

  // Nach dem Neuladen und nach jedem Verbindungsabbruch zurück an den eigenen Platz.
  useEffect(() => {
    if (socket && isConnected && session && !replaced && seatedOn.current !== socket.id) void enter(session);
  }, [socket, isConnected, session, replaced, enter]);

  // Nach dem Entsperren wirkt eine tote Verbindung oft noch lebendig.
  useEffect(() => {
    if (!socket) return;
    const check = async () => {
      if (document.visibilityState !== 'visible') return;
      if (!socket.connected) {
        socket.connect();
        return;
      }
      if (!sessionRef.current || seatedOn.current !== socket.id) return;
      if (!(await request(socket, 'sync', {}, 3000))) socket.disconnect().connect();
    };
    document.addEventListener('visibilitychange', check);
    window.addEventListener('online', check);
    return () => {
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('online', check);
    };
  }, [socket]);

  const act = useCallback(async (event: string, data?: object) => {
    if (!socket) return;
    setError('');
    const reply = await request(socket, event, data);
    if (!reply?.success) setError(reply?.error ?? NO_ANSWER);
  }, [socket]);

  const create = useCallback(async (username: string) => {
    setError('');
    try {
      const { data } = await apiClient.post<Session>('/create-lobby', { username });
      await enter(data);
    } catch (failure) {
      setError((isAxiosError(failure) && failure.response?.data?.error) || NO_ANSWER);
    }
  }, [enter]);

  /** Holt den Platz aus einem anderen Fenster zurück. */
  const takeOver = useCallback(() => {
    seatedOn.current = undefined;
    setReplaced(false);
  }, []);

  const leave = useCallback(async () => {
    // Aus einer laufenden Runde kommt man über die Startseite wieder zurück.
    if (state && [GamePhase.WAITING, GamePhase.COMPLETED].includes(state.phase)) clearSession();
    else clearTabSession();
    seatedOn.current = undefined;
    updateSession(null);
    setReplaced(false);
    setError('');
    if (socket) await request(socket, 'leave-lobby');
  }, [socket, state, updateSession]);

  return {
    isConnected, session, state, error, replaced,
    create,
    join: enter,
    takeOver,
    leave,
    startGame: useCallback(() => act('start-game'), [act]),
    submitOperation: useCallback((targets: string[]) => act('submit-operation', { targets }), [act]),
    submitVote: useCallback((target: string) => act('submit-vote', { target }), [act]),
    returnToLobby: useCallback(() => act('return-to-lobby'), [act]),
  };
}
