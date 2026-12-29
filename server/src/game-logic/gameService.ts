import { GAME_CONFIG, OPERATIONS, otherTeam, shuffle } from './config';
import { GameError, GameResults, OperationInfo, Team } from './types';

export interface Assignment {
  username: string;
  team: Team;
  operation: string;
  info: OperationInfo;
}

/** Verteilt Teams und Operationen. Jede Operation kommt höchstens einmal vor. */
export function assignTeamsAndOperations(players: string[]): Assignment[] {
  const impostors = GAME_CONFIG.IMPOSTOR_THRESHOLDS.find(
    ({ min, max }) => players.length >= min && players.length <= max
  );
  if (!impostors) throw new GameError(`Es müssen ${GAME_CONFIG.MIN_PLAYERS} bis ${GAME_CONFIG.MAX_PLAYERS} Spieler sein.`);

  const teams: Record<string, Team> = {};
  shuffle(players).forEach((player, index) => { teams[player] = index < impostors.count ? 'impostor' : 'agent'; });

  const available = Object.keys(OPERATIONS).filter(name => players.length > 5 || !OPERATIONS[name].changesTeam);
  const winCount = GAME_CONFIG.WIN_OPERATION_THRESHOLDS.find(({ max }) => players.length <= max)!.count;
  const operations = [
    ...shuffle(available.filter(name => OPERATIONS[name].changesWin)).slice(0, winCount),
    ...shuffle(available.filter(name => !OPERATIONS[name].changesWin)),
  ];

  // Neu mischen, damit die Operation nichts über das Team verrät.
  return shuffle(players).map((username, index) => ({
    username,
    team: teams[username],
    operation: operations[index],
    info: OPERATIONS[operations[index]].prepare(username, players, teams),
  }));
}

/** Teams nach Schläferagent und Agentenübertragung, in fester Reihenfolge. */
export function applyTeamChanges(players: Assignment[]): Record<string, Team> {
  const teams: Record<string, Team> = {};
  players.forEach(({ username, team, operation }) => {
    teams[username] = operation === 'sleeper agent' ? otherTeam(team) : team;
  });
  players.forEach(({ username, operation, info }) => {
    const target = info.targets?.[0];
    if (operation === 'spy transfer' && target) teams[username] = teams[target];
  });
  return teams;
}

/**
 * Wertet die Abstimmung aus. Nur eine eindeutige Mehrheit wählt jemanden heraus;
 * bei Gleichstand gewinnen die Hochstapler.
 */
export function calculateResults(players: Assignment[], votes: Record<string, string>): GameResults {
  const teams = applyTeamChanges(players);
  const counts: Record<string, number> = {};
  Object.values(votes).forEach(target => { counts[target] = (counts[target] ?? 0) + 1; });
  const most = Math.max(0, ...Object.values(counts));
  const leaders = Object.keys(counts).filter(name => counts[name] === most);
  const eliminated = leaders.length === 1 ? leaders[0] : null;
  const winner: Team = eliminated && teams[eliminated] === 'impostor' ? 'agent' : 'impostor';

  const won: Record<string, boolean> = {};
  players.forEach(({ username, operation, info }) => {
    if (operation === 'scapegoat') won[username] = eliminated === username;
    else won[username] = teams[username] === winner || (operation === 'grudge' && !!eliminated && info.targets?.[0] === eliminated);
  });
  // Zuletzt, weil Verliebtheit vom Ergebnis der anderen Person abhängt.
  players.filter(({ operation }) => operation === 'infatuation').forEach(({ username, info }) => {
    won[username] = won[info.targets![0]];
  });

  return {
    winner,
    eliminated,
    votes,
    players: players.map(({ username, operation }) => ({ username, team: teams[username], operation, won: won[username] })),
  };
}
