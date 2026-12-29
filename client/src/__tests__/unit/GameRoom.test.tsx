import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { GamePhase, type GameResults, type GameState } from '@/types';
import { gameState, operation, player, players, rememberSeat, renderApp } from '../utils/game';

async function openGame(state: GameState) {
  rememberSeat();
  const app = renderApp();
  await app.push(state);
  return app;
}

const results: GameResults = {
  winner: 'agent',
  eliminated: 'Anna',
  votes: { Jörg: 'Anna', Ben: 'Anna' },
  players: [
    { username: 'Jörg', team: 'agent', operation: 'secret tip', won: true },
    { username: 'Anna', team: 'impostor', operation: 'confession', won: false },
  ],
};

describe('Operation', () => {
  it('zeigt die Information vor dem Bestätigen, auf Deutsch', async () => {
    const { socket } = await openGame(gameState(GamePhase.OPERATION_ASSIGNMENT, { team: 'agent', operation: operation('secret tip') }));
    expect(screen.getByTestId('my-team')).toHaveTextContent('Du bist Agent');
    expect(screen.getByTestId('my-operation')).toHaveTextContent('Operation: Geheimer HinweisAnna ist Agent.');
    await userEvent.click(screen.getByRole('button', { name: 'Verstanden' }));
    expect(socket.sentTo('submit-operation')).toEqual([{ targets: [] }]);
  });

  it('verlangt genau zwei Personen und behält beim dritten Tipp die letzten zwei', async () => {
    const { socket } = await openGame(gameState(GamePhase.OPERATION_ASSIGNMENT, { team: 'agent', operation: operation('danish intelligence', 2) }));
    expect(screen.queryByRole('button', { name: 'Jörg' })).not.toBeInTheDocument();
    expect(screen.getByTestId('operation-submit')).toHaveTextContent('Wähle zwei Personen');
    await userEvent.click(screen.getByRole('button', { name: 'Anna' }));
    expect(screen.getByTestId('operation-submit')).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Ben' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cem' }));
    await userEvent.click(screen.getByTestId('operation-submit'));
    expect(socket.sentTo('submit-operation')).toEqual([{ targets: ['Ben', 'Cem'] }]);
  });

  it('sagt, auf wen gewartet wird, und zeigt Nachrichten anderer', async () => {
    await openGame(gameState(
      GamePhase.OPERATION_ASSIGNMENT,
      { team: 'agent', operation: operation('secret tip', 0, true), notes: ['Ben beichtet dir: „Ich bin Agent.“'] },
      { players: players.map(entry => ({ ...entry, done: !['Anna', 'Cem', 'Dana'].includes(entry.username), absent: entry.username === 'Dana' })) },
    ));
    expect(screen.getByRole('status')).toHaveTextContent('Warte auf Anna und Cem.');
    expect(screen.getByTestId('role-note')).toHaveTextContent('Ben beichtet dir');
  });

  it('erklärt, was passiert, wenn nur noch Leute ohne Verbindung fehlen', async () => {
    await openGame(gameState(
      GamePhase.OPERATION_ASSIGNMENT,
      { team: 'agent', operation: operation('secret tip', 0, true) },
      { players: players.map(entry => ({ ...entry, done: entry.username !== 'Anna', connected: entry.username !== 'Anna' })) },
    ));
    expect(screen.getByRole('status')).toHaveTextContent('Warte auf Anna. Wer offline bleibt, wird übersprungen.');
  });

  it('lässt sich vor dem Nachbarn verdecken', async () => {
    await openGame(gameState(GamePhase.OPERATION_ASSIGNMENT, { team: 'impostor', operation: operation('secret tip') }));
    await userEvent.click(screen.getByRole('button', { name: /Verdecken/ }));
    expect(screen.queryByText(/Hochstapler/)).not.toBeInTheDocument();
  });

  it('nennt nach dem heimlichen Wechsel kein Team', async () => {
    await openGame(gameState(GamePhase.OPERATION_ASSIGNMENT, { team: 'unknown', operation: operation('spy transfer', 1, true) }));
    expect(screen.getByTestId('my-team')).toHaveTextContent('Dein Team bleibt geheim');
  });
});

describe('Abstimmung', () => {
  const voting = (vote: string | null = null) => gameState(GamePhase.VOTING, { team: 'agent', operation: operation('secret tip', 0, true), vote }, {
    players: [player('Jörg', { done: !!vote }), player('Anna', { operation: 'hidden' }), player('Ben', { operation: 'confession', done: true })],
  });

  it('gibt die Stimme erst nach dem Bestätigen ab', async () => {
    const { socket, push } = await openGame(voting());
    await userEvent.click(screen.getByRole('button', { name: 'Ben' }));
    await userEvent.click(screen.getByRole('button', { name: 'Anna' }));
    expect(socket.sentTo('submit-vote')).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: 'Für Anna stimmen' }));
    expect(socket.sentTo('submit-vote')).toEqual([{ target: 'Anna' }]);
    await push(voting('Anna'));
    expect(screen.getByRole('status')).toHaveTextContent('Du hast für Anna gestimmt. Warte auf Anna.');
  });

  it('gibt den Knopf nach einem Fehler wieder frei', async () => {
    const { socket } = await openGame(voting());
    socket.replies['submit-vote'] = { success: false, error: 'Wähle eine andere Person aus.' };
    await userEvent.click(screen.getByRole('button', { name: 'Anna' }));
    await userEvent.click(screen.getByTestId('confirm-vote-button'));
    expect(screen.getByRole('alert')).toHaveTextContent('Wähle eine andere Person aus.');
    expect(screen.getByTestId('confirm-vote-button')).toBeEnabled();
  });

  it('zeigt Operationen, geheime nur als geheim, und die eigene Rolle erst auf Wunsch', async () => {
    await openGame(voting());
    expect(screen.getByRole('button', { name: 'Anna' })).toHaveTextContent('Geheime Operation');
    expect(screen.getByRole('button', { name: 'Ben' })).toHaveTextContent('Beichtehat gestimmt');
    expect(screen.queryByTestId('my-team')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Deine Rolle ansehen' }));
    expect(screen.getByTestId('my-team')).toHaveTextContent('Du bist Agent');
  });
});

describe('Ergebnis und nächste Runde', () => {
  it('nennt Sieger, herausgewählte Person und eigenes Ergebnis', async () => {
    await openGame(gameState(GamePhase.COMPLETED, { team: 'agent' }, { results }));
    expect(screen.getByTestId('result-summary')).toHaveTextContent(
      'Die Agenten gewinnenAnna wurde herausgewählt und war Hochstapler.Du hast gewonnen.'
    );
  });

  it('erklärt den Gleichstand', async () => {
    await openGame(gameState(GamePhase.COMPLETED, {}, { results: { ...results, winner: 'impostor', eliminated: null } }));
    expect(screen.getByTestId('result-summary')).toHaveTextContent('Die Hochstapler gewinnenGleichstand, niemand wurde herausgewählt.');
  });

  it('spielt mehrere Runden, auch mit derselben Operation', async () => {
    const { socket, push } = await openGame(gameState(GamePhase.OPERATION_ASSIGNMENT, { team: 'agent', operation: operation('confession', 1) }));
    for (let round = 1; round <= 2; round++) {
      await push(gameState(GamePhase.OPERATION_ASSIGNMENT, { team: 'agent', operation: operation('confession', 1) }));
      expect(screen.getByTestId('operation-submit')).toBeDisabled(); // Keine alte Auswahl.
      await userEvent.click(screen.getByRole('button', { name: 'Anna' }));
      await userEvent.click(screen.getByTestId('operation-submit'));
      expect(socket.sentTo('submit-operation')).toHaveLength(round);
      await push(gameState(GamePhase.VOTING, { operation: operation('confession', 1, true) }));
      await push(gameState(GamePhase.COMPLETED, {}, { results }));
      await userEvent.click(screen.getByTestId('play-again-button'));
      expect(socket.sentTo('return-to-lobby')).toHaveLength(round);
      await push(gameState(GamePhase.WAITING));
      expect(screen.getByTestId('game-lobby')).toBeInTheDocument();
    }
  });

  it('lässt nur den Host die nächste Runde öffnen', async () => {
    await openGame(gameState(GamePhase.COMPLETED, { isHost: false }, {
      results, players: players.map(entry => ({ ...entry, isHost: entry.username === 'Anna' })),
    }));
    expect(screen.queryByTestId('play-again-button')).not.toBeInTheDocument();
    expect(screen.getByText('Anna startet die nächste Runde.')).toBeInTheDocument();
  });
});
