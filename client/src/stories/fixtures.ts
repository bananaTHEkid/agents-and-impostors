import { GamePhase, type GameScreenProps, type GameState, type Me } from '@/types';

const names = ['Jörg', 'Anna-Lena', 'Ben', 'Cem', 'Maximilian von Berg'];

const done = async () => undefined;

/** Eigenschaften einer Spielansicht, so wie sie der Server für Jörg schicken würde. */
export function screenProps(phase: GamePhase, me: Partial<Me> = {}, extra: Partial<GameState> = {}): GameScreenProps {
  return {
    state: {
      lobbyCode: 'ABC234',
      phase,
      players: names.map((username, index) => ({
        username, isHost: index === 0, connected: index !== 3, absent: false, done: index === 1,
        operation: phase === GamePhase.WAITING ? null : ['hidden', 'confession', 'old photographs', 'hidden', 'secret intel'][index],
      })),
      me: { username: 'Jörg', isHost: true, team: null, operation: null, vote: null, notes: [], ...me },
      results: null,
      ...extra,
    },
    isConnected: true,
    error: '',
    startGame: done, submitOperation: done, submitVote: done, returnToLobby: done, leave: done,
  };
}
