import { OPERATIONS } from '../game-logic/config';
import { applyTeamChanges, assignTeamsAndOperations, Assignment, calculateResults } from '../game-logic/gameService';
import { Team } from '../game-logic/types';
import { normalizeUsername, validateUsername } from '../utils/validators';

const names = (count: number) => Array.from({ length: count }, (_, index) => `p${index + 1}`);

const player = (username: string, team: Team, operation = 'secret tip', targets?: string[]): Assignment =>
  ({ username, team, operation, info: { targets } });

const wonBy = (players: Assignment[], votes: Record<string, string>) =>
  Object.fromEntries(calculateResults(players, votes).players.map(({ username, won }) => [username, won]));

describe('Verteilung zum Spielstart', () => {
  it.each([0, 4, 11])('lehnt %i Spieler ab', count => {
    expect(() => assignTeamsAndOperations(names(count))).toThrow('5 bis 10 Spieler');
  });

  it.each([[5, 2, 1], [6, 2, 1], [7, 3, 2], [8, 3, 2], [9, 3, 2], [10, 3, 3]])(
    'verteilt bei %i Spielern %i Hochstapler und %i Siegziel-Operationen, keine doppelt',
    (count, impostors, winOperations) => {
      for (let run = 0; run < 50; run++) {
        const result = assignTeamsAndOperations(names(count));
        expect(result.map(({ username }) => username).sort()).toEqual(names(count).sort());
        expect(result.filter(({ team }) => team === 'impostor')).toHaveLength(impostors);
        expect(result.filter(({ operation }) => OPERATIONS[operation].changesWin)).toHaveLength(winOperations);
        expect(new Set(result.map(({ operation }) => operation)).size).toBe(count);
        expect(result.every(({ info }) => !!info.message && !info.message.includes('undefined'))).toBe(true);
      }
    }
  );

  it('lässt bei 5 Spielern Operationen weg, die Teams verschieben', () => {
    for (let run = 0; run < 100; run++) {
      expect(assignTeamsAndOperations(names(5)).some(({ operation }) => OPERATIONS[operation].changesTeam)).toBe(false);
    }
  });

  it('verrät über die Operation nicht das Team', () => {
    const teams = new Set<Team>();
    for (let run = 0; run < 200; run++) {
      assignTeamsAndOperations(names(5)).filter(({ operation }) => OPERATIONS[operation].changesWin).forEach(({ team }) => teams.add(team));
    }
    expect(teams).toEqual(new Set(['agent', 'impostor']));
  });
});

describe('Auswertung', () => {
  const table = [player('a1', 'agent'), player('a2', 'agent'), player('a3', 'agent'), player('i1', 'impostor'), player('i2', 'impostor')];

  it('lässt die Agenten gewinnen, wenn ein Hochstapler herausgewählt wird', () => {
    const result = calculateResults(table, { a1: 'i1', a2: 'i1', i1: 'a1' });
    expect(result).toMatchObject({ eliminated: 'i1', winner: 'agent' });
  });

  it('lässt die Hochstapler gewinnen, wenn ein Agent herausgewählt wird', () => {
    const result = calculateResults(table, { a2: 'a1', i1: 'a1', a1: 'i1' });
    expect(result).toMatchObject({ eliminated: 'a1', winner: 'impostor' });
  });

  it('wählt bei Gleichstand niemanden heraus und lässt die Hochstapler gewinnen', () => {
    const result = calculateResults(table, { a1: 'i1', a2: 'i1', i1: 'a1', i2: 'a1' });
    expect(result).toMatchObject({ eliminated: null, winner: 'impostor' });
  });

  it('Sündenbock gewinnt nur, wenn er herausgewählt wird', () => {
    const players = [player('goat', 'agent', 'scapegoat'), ...table];
    expect(wonBy(players, { a1: 'goat', a2: 'goat' })).toMatchObject({ goat: true, a1: false, i1: true });
    expect(wonBy(players, { a1: 'i1', a2: 'i1' })).toMatchObject({ goat: false, a1: true });
  });

  it('Groll gewinnt zusätzlich, wenn das Ziel herausgewählt wird', () => {
    const players = [player('g', 'impostor', 'grudge', ['a1']), player('h', 'impostor', 'grudge', ['i1']), ...table];
    expect(wonBy(players, { a2: 'i1', a3: 'i1' })).toMatchObject({ g: false, h: true });
  });

  it('Verliebtheit teilt das Ergebnis der anderen Person, auch das des Sündenbocks', () => {
    const players = [player('love', 'agent', 'infatuation', ['goat']), player('goat', 'agent', 'scapegoat'), ...table];
    expect(wonBy(players, { a1: 'goat', a2: 'goat' }).love).toBe(true);
    expect(wonBy(players, { a1: 'i1', a2: 'i1' }).love).toBe(false);
  });

  it('dreht das Team des Schläferagenten und zieht die Agentenübertragung nach', () => {
    const players = [
      player('spy', 'impostor', 'spy transfer', ['sleeper']),
      player('idle', 'impostor', 'spy transfer'),
      player('sleeper', 'impostor', 'sleeper agent'),
    ];
    expect(applyTeamChanges(players)).toEqual({ sleeper: 'agent', spy: 'agent', idle: 'impostor' });
  });
});

describe('Hinweise', () => {
  const teams: Record<string, Team> = { me: 'agent', a: 'agent', b: 'impostor' };

  it('Dänischer Geheimdienst nennt beide Teams', () => {
    expect(OPERATIONS['danish intelligence'].resolve!('me', ['a', 'b'], teams).message).toBe('a ist Agent. b ist Hochstapler.');
  });

  it('Begegnung sagt beiden dasselbe', () => {
    expect(OPERATIONS['unfortunate encounter'].resolve!('me', ['b'], teams)).toEqual({
      message: 'Von dir und b ist mindestens einer Hochstapler.',
      note: 'Begegnung mit me: Von dir und me ist mindestens einer Hochstapler.',
    });
  });
});

describe('Namen', () => {
  it.each(['Jörg', 'Max M', 'Anna-Lena', 'Zoë', 'p1', 'J.R.'])('erlaubt %s', name => {
    expect(validateUsername(normalizeUsername(name))).toBe(true);
  });

  it.each(['', ' ', 'x', '--', '<b>hi</b>', 'a'.repeat(21), undefined, 7])('lehnt %p ab', name => {
    expect(validateUsername(normalizeUsername(name))).toBe(false);
  });

  it('fasst Leerzeichen zusammen', () => {
    expect(normalizeUsername('  Max   M ')).toBe('Max M');
  });
});
