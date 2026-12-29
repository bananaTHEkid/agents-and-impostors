import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { GamePhase } from '@/types';
import { gameState, player, players, rememberSeat, renderApp } from '../utils/game';

async function openLobby(state = gameState(GamePhase.WAITING)) {
  rememberSeat();
  const app = renderApp();
  await app.push(state);
  return app;
}

describe('Lobby', () => {
  it('zeigt Code, Spieler und Host', async () => {
    await openLobby();
    expect(screen.getByTestId('code-viewer')).toHaveTextContent('ABC234');
    expect(screen.getByTestId('player-list').children).toHaveLength(5);
    expect(screen.getByTestId('player-list').children[0]).toHaveTextContent('Jörg (du)Host');
  });

  it('startet das Spiel nur beim Host', async () => {
    const { socket, push } = await openLobby();
    await userEvent.click(screen.getByTestId('start-game-button'));
    expect(socket.sentTo('start-game')).toHaveLength(1);
    await push(gameState(GamePhase.WAITING, { isHost: false }, {
      players: players.map(entry => ({ ...entry, isHost: entry.username === 'Anna' })),
    }));
    expect(screen.queryByTestId('start-game-button')).not.toBeInTheDocument();
    expect(screen.getByText('Anna startet das Spiel.')).toBeInTheDocument();
  });

  it('zählt nur Leute, die da sind', async () => {
    await openLobby(gameState(GamePhase.WAITING, {}, {
      players: [...players.slice(0, 4), player('Dana', { connected: false, absent: true })],
    }));
    expect(screen.getByText('Es fehlt noch 1 Person.')).toBeInTheDocument();
    expect(screen.getByText('ist offline')).toBeInTheDocument();
    expect(screen.getByTestId('start-game-button')).toBeDisabled();
  });

  it('kopiert den Einladungslink, wenn das Gerät kein Teilen kennt', async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    await openLobby();
    await user.click(screen.getByTestId('share-button'));
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/?code=ABC234`);
    expect(await screen.findByText(/Link kopiert/)).toBeInTheDocument();
  });

  it('vergisst die Lobby nach dem Verlassen, auch wenn noch ein Zustand eintrifft', async () => {
    const { socket, push } = await openLobby();
    await userEvent.click(screen.getByTestId('exit-game-button'));
    await waitFor(() => expect(socket.sentTo('leave-lobby')).toHaveLength(1));
    await push(gameState(GamePhase.WAITING));
    expect(screen.getByTestId('landing-page')).toBeInTheDocument();
    expect(screen.queryByTestId('resume-button')).not.toBeInTheDocument();
  });
});
