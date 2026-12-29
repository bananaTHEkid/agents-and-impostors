import { OperationInfo, Team } from './types';

export const GAME_CONFIG = {
  MIN_PLAYERS: 5,
  MAX_PLAYERS: 10,
  IMPOSTOR_THRESHOLDS: [
    { min: 5, max: 6, count: 2 },
    { min: 7, max: 10, count: 3 },
  ],
  /** So viele Operationen, die das Siegziel verändern, sind je Partie im Spiel. */
  WIN_OPERATION_THRESHOLDS: [
    { max: 6, count: 1 },
    { max: 9, count: 2 },
    { max: 10, count: 3 },
  ],
};

export const TEAM_LABEL: Record<Team, string> = { agent: 'Agent', impostor: 'Hochstapler' };

export const otherTeam = (team: Team): Team => (team === 'agent' ? 'impostor' : 'agent');

export function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

type Teams = Record<string, Team>;

export interface Operation {
  /** Andere sehen nur, dass die Operation geheim ist. */
  hidden: boolean;
  /** Verändert, wann der Besitzer gewinnt. */
  changesWin?: boolean;
  /** Wechselt das Team des Besitzers, bei 5 Spielern nicht im Spiel. */
  changesTeam?: boolean;
  /** Wie viele Personen der Besitzer auswählt. */
  targetCount: 0 | 1 | 2;
  /** Wird bei Spielstart einmal berechnet. */
  prepare: (self: string, players: string[], teams: Teams) => OperationInfo;
  /** Wird berechnet, sobald der Besitzer seine Auswahl bestätigt. */
  resolve?: (self: string, targets: string[], teams: Teams) => { message: string; note?: string };
}

const others = (self: string, players: string[]) => shuffle(players.filter(player => player !== self));
const is = (player: string, teams: Teams) => `${player} ist ${TEAM_LABEL[teams[player]]}.`;
const choose = (message: string) => () => ({ message });

const tip = (self: string, players: string[], teams: Teams): OperationInfo => ({
  message: is(others(self, players)[0], teams),
});

export const OPERATIONS: Record<string, Operation> = {
  grudge: {
    hidden: true,
    changesWin: true,
    targetCount: 0,
    prepare: (self, players, teams) => {
      const target = others(self, players).find(player => teams[player] !== teams[self])!;
      return { targets: [target], message: `Du hast eine Rechnung mit ${target} offen. Du gewinnst auch dann, wenn ${target} herausgewählt wird.` };
    },
  },
  infatuation: {
    hidden: true,
    changesWin: true,
    targetCount: 0,
    prepare: (self, players) => {
      const [target] = others(self, players);
      return { targets: [target], message: `Du bist verliebt in ${target}. Du gewinnst nur, wenn ${target} gewinnt.` };
    },
  },
  scapegoat: {
    hidden: true,
    changesWin: true,
    targetCount: 0,
    prepare: () => ({ message: 'Du gewinnst nur, wenn du selbst herausgewählt wirst.' }),
  },
  'sleeper agent': {
    hidden: true,
    changesWin: true,
    changesTeam: true,
    targetCount: 0,
    prepare: (self, _players, teams) => ({
      message: `In Wahrheit gehörst du zu den ${otherTeam(teams[self]) === 'agent' ? 'Agenten' : 'Hochstaplern'}. Hinweise anderer zeigen dich trotzdem als ${TEAM_LABEL[teams[self]]}.`,
    }),
  },
  'secret intel': {
    hidden: false,
    targetCount: 0,
    prepare: (self, players, teams) => {
      const [first, second] = others(self, players);
      return { message: `${is(first, teams)} ${is(second, teams)}` };
    },
  },
  'secret tip': { hidden: true, targetCount: 0, prepare: tip },
  'anonymous tip': { hidden: false, targetCount: 0, prepare: tip },
  'old photographs': {
    hidden: false,
    targetCount: 0,
    prepare: (self, players, teams) => {
      const pool = others(self, players);
      const first = pool.find(player => pool.some(other => other !== player && teams[other] === teams[player]))!;
      const second = pool.find(player => player !== first && teams[player] === teams[first])!;
      return { message: `${first} und ${second} sind im selben Team.` };
    },
  },
  confession: {
    hidden: false,
    targetCount: 1,
    prepare: choose('Wähle eine Person. Sie erfährt, in welchem Team du bist.'),
    resolve: (self, [target], teams) => ({
      message: `${target} weiß jetzt, dass du ${TEAM_LABEL[teams[self]]} bist.`,
      note: `${self} beichtet dir: „Ich bin ${TEAM_LABEL[teams[self]]}.“`,
    }),
  },
  'danish intelligence': {
    hidden: false,
    targetCount: 2,
    prepare: choose('Wähle zwei Personen. Du erfährst, in welchem Team sie sind.'),
    resolve: (_self, [first, second], teams) => ({ message: `${is(first, teams)} ${is(second, teams)}` }),
  },
  'unfortunate encounter': {
    hidden: false,
    targetCount: 1,
    prepare: choose('Wähle eine Person. Ihr erfahrt beide, ob unter euch ein Hochstapler ist.'),
    resolve: (self, [target], teams) => {
      const bothAgents = teams[self] === 'agent' && teams[target] === 'agent';
      const text = (other: string) => (bothAgents
        ? `Du und ${other} seid beide Agenten.`
        : `Von dir und ${other} ist mindestens einer Hochstapler.`);
      return { message: text(target), note: `Begegnung mit ${self}: ${text(self)}` };
    },
  },
  'spy transfer': {
    hidden: false,
    changesWin: true,
    changesTeam: true,
    targetCount: 1,
    prepare: choose('Wähle eine Person. Du wechselst heimlich in ihr Team.'),
    resolve: (_self, [target]) => ({
      message: `Du spielst jetzt im selben Team wie ${target}. Welches das ist, erfährst du erst am Ende.`,
    }),
  },
};
