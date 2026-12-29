import { act, render } from '@testing-library/react';
import type { Socket } from 'socket.io-client';
import App from '@/App';
import { SocketContext } from '@/contexts/SocketContext';
import { GamePhase, type GameState, type Me, type Player } from '@/types';

type Handler = (data?: unknown) => void;
type Reply = Record<string, unknown> | null;

export const seat = { lobbyCode: 'ABC234', username: 'Jörg', accessToken: 'token-1' };

/** Steht für den Server: merkt sich Anfragen und beantwortet sie. */
export class FakeSocket {
  id: string | undefined = 'socket-1';
  connected = true;
  sent: Array<{ event: string; data: Record<string, unknown> }> = [];
  replies: Record<string, Reply> = { 'join-lobby': { success: true, ...seat } };
  private handlers = new Map<string, Set<Handler>>();

  on(event: string, handler: Handler) {
    this.handlers.set(event, (this.handlers.get(event) ?? new Set()).add(handler));
    return this;
  }
  off(event: string, handler: Handler) {
    this.handlers.get(event)?.delete(handler);
    return this;
  }
  emit(event: string, data: Record<string, unknown>, reply: (answer: Reply) => void) {
    this.sent.push({ event, data });
    const answer = event in this.replies ? this.replies[event] : { success: true };
    if (answer) reply(answer);
    return this;
  }
  connect() { return this; }
  disconnect() { return this; }
  receive(event: string, data?: unknown) { this.handlers.get(event)?.forEach(handler => handler(data)); }
  sentTo(event: string) { return this.sent.filter(entry => entry.event === event).map(({ data }) => data); }
}

export const player = (username: string, extra: Partial<Player> = {}): Player =>
  ({ username, isHost: false, connected: true, absent: false, done: false, operation: null, ...extra });

export const players = [player('Jörg', { isHost: true }), ...['Anna', 'Ben', 'Cem', 'Dana'].map(name => player(name))];

export function gameState(phase: GamePhase, me: Partial<Me> = {}, extra: Partial<GameState> = {}): GameState {
  return {
    lobbyCode: seat.lobbyCode,
    phase,
    players,
    me: { username: 'Jörg', isHost: true, team: null, operation: null, vote: null, notes: [], ...me },
    results: null,
    ...extra,
  };
}

export const operation = (name: string, targetCount = 0, done = false, message = 'Anna ist Agent.') =>
  ({ name, targetCount, done, message, targets: [] });

export function renderApp(socket = new FakeSocket()) {
  const tree = (isConnected: boolean) => (
    <SocketContext.Provider value={{ socket: socket as unknown as Socket, isConnected }}>
      <App />
    </SocketContext.Provider>
  );
  const view = render(tree(true));
  return {
    socket,
    push: (state: GameState) => act(async () => socket.receive('state', state)),
    receive: (event: string) => act(async () => socket.receive(event)),
    goOffline: () => act(async () => { socket.connected = false; view.rerender(tree(false)); }),
    comeBack: (id: string) => act(async () => { socket.id = id; socket.connected = true; view.rerender(tree(true)); }),
  };
}

export const rememberSeat = () => window.sessionStorage.setItem('triple.session', JSON.stringify(seat));
