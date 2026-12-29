export enum GamePhase {
  WAITING = 'waiting',
  OPERATION_ASSIGNMENT = 'operation_assignment',
  VOTING = 'voting',
  COMPLETED = 'completed',
}

export type Team = 'agent' | 'impostor';

/** Eine Fehlermeldung, die der Spieler genau so angezeigt bekommt. */
export class GameError extends Error {}

/** Privater Zustand einer Operation, liegt als JSON in players.operation_info. */
export interface OperationInfo {
  /** Text, den nur der Besitzer sieht. */
  message?: string;
  /** Vom Server oder vom Spieler bestimmte Zielpersonen. */
  targets?: string[];
  /** Was andere diesem Spieler verraten haben (Beichte, Begegnung). */
  notes?: string[];
}

export interface LobbyRow {
  id: string;
  lobby_code: string;
  status: 'waiting' | 'playing' | 'completed';
  phase: GamePhase;
  host_username: string;
  results: string | null;
}

export interface PlayerRow {
  id: number;
  username: string;
  lobby_id: string;
  team: Team | '';
  operation: string | null;
  operation_info: string | null;
  operation_accepted: 0 | 1;
  /** 1 = länger weg oder ausgestiegen, das Spiel wartet nicht mehr auf diese Person. */
  absent: 0 | 1;
}

export interface GameResults {
  winner: Team;
  eliminated: string | null;
  votes: Record<string, string>;
  players: Array<{ username: string; team: Team; operation: string; won: boolean }>;
}

/** Alles, was ein einzelner Spieler sehen darf. Wird bei jeder Änderung komplett gesendet. */
export interface ClientState {
  lobbyCode: string;
  phase: GamePhase;
  players: Array<{
    username: string;
    isHost: boolean;
    connected: boolean;
    absent: boolean;
    /** Operation bestätigt bzw. Stimme abgegeben, je nach Phase. */
    done: boolean;
    /** Schlüssel der Operation oder 'hidden'. */
    operation: string | null;
  }>;
  me: {
    username: string;
    isHost: boolean;
    team: Team | 'unknown' | null;
    operation: { name: string; message: string; targetCount: number; targets: string[]; done: boolean } | null;
    vote: string | null;
    notes: string[];
  };
  results: GameResults | null;
}
