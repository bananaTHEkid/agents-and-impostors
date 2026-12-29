import React from 'react';
import Screen from '@/components/Screen';
import { Button } from '@/components/ui/button';
import { usePending } from '@/hooks/usePending';
import { TEAM_NAME, operationLabel } from '@/operations';
import type { GameScreenProps } from '@/types';

const Results: React.FC<GameScreenProps> = ({ state, isConnected, error, returnToLobby, leave }) => {
  const { me, players, results } = state;
  const [pending, run] = usePending();
  if (!results) return null;

  const { winner, eliminated, votes } = results;
  const mine = results.players.find(player => player.username === me.username);
  const out = results.players.find(player => player.username === eliminated);
  const host = players.find(player => player.isHost);
  const sorted = [...results.players].sort((a, b) => Number(b.won) - Number(a.won));

  return (
    <Screen
      testId="game-room"
      error={error}
      offline={!isConnected}
      onLeave={leave}
      footer={me.isHost
        ? <Button onClick={() => run(returnToLobby)} disabled={pending || !isConnected} data-testid="play-again-button">Nochmal spielen</Button>
        : <p role="status" className="py-2 text-center">{host?.username} startet die nächste Runde.</p>}
    >
      <section className="rounded-2xl bg-indigo-800 p-5 text-white" data-testid="result-summary">
        <h1 className="text-3xl font-bold">{winner === 'agent' ? 'Die Agenten gewinnen' : 'Die Hochstapler gewinnen'}</h1>
        <p className="mt-2 break-words text-lg">
          {out ? `${out.username} wurde herausgewählt und war ${TEAM_NAME[out.team]}.` : 'Gleichstand, niemand wurde herausgewählt.'}
        </p>
        {mine && <p className="mt-3 text-lg font-bold" data-testid="my-result">{mine.won ? 'Du hast gewonnen.' : 'Du hast verloren.'}</p>}
      </section>

      <ul className="divide-y divide-slate-200 rounded-2xl bg-white" aria-label="Alle Rollen">
        {sorted.map(({ username, team, operation, won }) => (
          <li key={username} className="flex items-start justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="break-words font-semibold">{username}{username === me.username && <span className="font-normal text-slate-600"> (du)</span>}</p>
              <p className="text-sm text-slate-700">{TEAM_NAME[team]}, Operation: {operationLabel(operation)}</p>
              <p className="break-words text-sm text-slate-700">{votes[username] ? `Stimme für ${votes[username]}` : 'Keine Stimme abgegeben'}</p>
            </div>
            <span className={`shrink-0 rounded-lg px-2 py-1 text-sm font-semibold ${won ? 'bg-emerald-100 text-emerald-900' : 'bg-slate-200 text-slate-800'}`}>
              {won ? 'Gewonnen' : 'Verloren'}
            </span>
          </li>
        ))}
      </ul>
    </Screen>
  );
};

export default Results;
