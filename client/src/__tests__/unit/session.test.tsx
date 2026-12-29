import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { GamePhase } from '@/types';
import { FakeSocket, gameState, operation, rememberSeat, renderApp, seat } from '../utils/game';

const inOperation = () => gameState(GamePhase.OPERATION_ASSIGNMENT, { team: 'agent', operation: operation('secret tip') });

describe('Zurück ins Spiel', () => {
  it('nimmt nach dem Neuladen den eigenen Platz wieder ein und landet in der laufenden Runde', async () => {
    rememberSeat();
    const { socket, push } = renderApp();
    await waitFor(() => expect(socket.sentTo('join-lobby')).toEqual([seat]));
    await push(inOperation());
    expect(screen.getByTestId('game-room')).toBeInTheDocument();
  });

  it('meldet sich nach jedem Verbindungsabbruch neu an und zeigt den Abbruch nur so lange an', async () => {
    rememberSeat();
    const { socket, push, goOffline, comeBack } = renderApp();
    await push(inOperation());
    for (const id of ['socket-2', 'socket-3']) {
      await goOffline();
      expect(screen.getByText(/Keine Verbindung/)).toBeInTheDocument();
      expect(screen.getByTestId('operation-submit')).toBeDisabled();
      await comeBack(id);
      expect(screen.queryByText(/Keine Verbindung/)).not.toBeInTheDocument();
    }
    expect(socket.sentTo('join-lobby')).toHaveLength(3);
  });

  it('prüft nach dem Entsperren die Verbindung', async () => {
    rememberSeat();
    const { socket, push } = renderApp();
    await push(inOperation());
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(socket.sentTo('sync')).toHaveLength(1);
  });

  it('hält den Bildschirm nur im Spiel wach, auch nach dem Entsperren', async () => {
    const release = vi.fn(async () => undefined);
    const request = vi.fn(async () => ({ release }));
    Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true });
    try {
      rememberSeat();
      const { push } = renderApp();
      expect(request).not.toHaveBeenCalled();
      await push(gameState(GamePhase.WAITING));
      await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
      expect(request).toHaveBeenCalledTimes(2);
      await userEvent.click(screen.getByTestId('exit-game-button'));
      await waitFor(() => expect(release).toHaveBeenCalled());
    } finally {
      Reflect.deleteProperty(navigator, 'wakeLock');
    }
  });

  it('geht mit Erklärung zur Startseite, wenn es die Lobby nicht mehr gibt', async () => {
    rememberSeat();
    const socket = new FakeSocket();
    socket.replies['join-lobby'] = { success: false, error: 'Diese Lobby gibt es nicht. Prüfe den Code.' };
    renderApp(socket);
    expect(await screen.findByText('Diese Lobby gibt es nicht. Prüfe den Code.')).toBeInTheDocument();
    expect(screen.getByTestId('landing-page')).toBeInTheDocument();
    expect(window.sessionStorage.getItem('triple.session')).toBeNull();
  });

  it('behält den Platz bei einer Störung und bietet einen neuen Versuch an', async () => {
    rememberSeat();
    const socket = new FakeSocket();
    socket.replies['join-lobby'] = { success: false, temporary: true, error: 'Das hat nicht geklappt.' };
    renderApp(socket);
    await userEvent.click(await screen.findByRole('button', { name: 'Noch einmal versuchen' }));
    expect(socket.sentTo('join-lobby')).toEqual([seat, seat]);
  });

  it('bietet nach dem Verlassen einer laufenden Runde die Rückkehr an', async () => {
    rememberSeat();
    const { socket, push } = renderApp();
    await push(inOperation());
    window.localStorage.setItem('triple.session', JSON.stringify(seat));
    await userEvent.click(screen.getByTestId('exit-game-button'));
    expect(socket.sentTo('leave-lobby')).toHaveLength(0); // Erst nachfragen.
    await userEvent.click(screen.getByTestId('confirm-leave-button'));
    expect(socket.sentTo('leave-lobby')).toHaveLength(1);
    await userEvent.click(screen.getByTestId('resume-button'));
    expect(socket.sentTo('join-lobby')).toHaveLength(2);
  });

  it('spielt nur in einem Fenster weiter', async () => {
    rememberSeat();
    const { socket, push, receive, goOffline, comeBack } = renderApp();
    await push(inOperation());
    await receive('replaced');
    expect(screen.getByTestId('replaced-screen')).toBeInTheDocument();
    await goOffline();
    await comeBack('socket-2');
    expect(socket.sentTo('join-lobby')).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: 'Hier weiterspielen' }));
    expect(socket.sentTo('join-lobby')).toHaveLength(2);
  });
});
