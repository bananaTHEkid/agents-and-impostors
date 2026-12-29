export enum GamePhase {
  WAITING = 'waiting',
  OPERATION_ASSIGNMENT = 'operation_assignment',
  VOTING = 'voting',
  COMPLETED = 'completed',
}

export type Team = 'agent' | 'impostor';

export interface Player {
  username: string;
  isHost: boolean;
  connected: boolean;
  /** Länger weg oder ausgestiegen, das Spiel wartet nicht mehr auf diese Person. */
  absent: boolean;
  /** Operation bestätigt bzw. Stimme abgegeben, je nach Phase. */
  done: boolean;
  /** Schlüssel der Operation oder 'hidden'. */
  operation: string | null;
}

export interface MyOperation {
  name: string;
  message: string;
  targetCount: number;
  targets: string[];
  done: boolean;
}

export interface Me {
  username: string;
  isHost: boolean;
  team: Team | 'unknown' | null;
  operation: MyOperation | null;
  vote: string | null;
  notes: string[];
}

export interface GameResults {
  winner: Team;
  eliminated: string | null;
  votes: Record<string, string>;
  players: Array<{ username: string; team: Team; operation: string; won: boolean }>;
}

/** Der vollständige Zustand, den der Server bei jeder Änderung schickt. */
export interface GameState {
  lobbyCode: string;
  phase: GamePhase;
  players: Player[];
  me: Me;
  results: GameResults | null;
}

export interface Session {
  lobbyCode: string;
  username: string;
  accessToken: string;
}

export interface GameActions {
  startGame: () => Promise<void>;
  submitOperation: (targets: string[]) => Promise<void>;
  submitVote: (target: string) => Promise<void>;
  returnToLobby: () => Promise<void>;
  leave: () => Promise<void>;
}

export interface GameScreenProps extends GameActions {
  state: GameState;
  isConnected: boolean;
  error: string;
}
