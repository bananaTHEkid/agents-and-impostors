import React, { useState } from 'react';
import { FiShare2 } from 'react-icons/fi';
import PlayerName from '@/components/PlayerName';
import Screen from '@/components/Screen';
import { Button } from '@/components/ui/button';
import { usePending } from '@/hooks/usePending';
import { MIN_PLAYERS } from '@/operations';
import { inviteLink } from '@/session';
import type { GameScreenProps } from '@/types';

const GameLobby: React.FC<GameScreenProps> = ({ state, isConnected, error, startGame, leave }) => {
  const { players, me, lobbyCode } = state;
  const [shareNote, setShareNote] = useState('');
  const [pending, run] = usePending();

  const ready = players.filter(player => !player.absent).length;
  const missing = MIN_PLAYERS - ready;
  const host = players.find(player => player.isHost);

  const share = async () => {
    const url = inviteLink(lobbyCode);
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Triple', text: `Spiel mit, Lobby ${lobbyCode}:`, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setShareNote('Link kopiert. Schick ihn den anderen.');
    } catch (failure) {
      // Teilen abgebrochen ist kein Fehler.
      if ((failure as Error)?.name !== 'AbortError') setShareNote(`Schick den anderen diesen Link: ${url}`);
    }
  };

  const status = missing > 0
    ? `Es ${missing === 1 ? 'fehlt noch 1 Person' : `fehlen noch ${missing} Personen`}.`
    : me.isHost ? 'Ihr könnt loslegen.' : `${host?.username} startet das Spiel.`;

  return (
    <Screen
      testId="game-lobby"
      error={error}
      offline={!isConnected}
      onLeave={leave}
      footer={(
        <>
          <p role="status" className="text-center">{status}</p>
          {me.isHost && (
            <Button onClick={() => run(startGame)} disabled={missing > 0 || pending || !isConnected} data-testid="start-game-button">
              Spiel starten
            </Button>
          )}
        </>
      )}
    >
      <section className="rounded-2xl bg-indigo-800 p-5 text-center text-white">
        <h1>Lobby-Code</h1>
        <p className="my-2 select-all text-4xl font-bold tracking-[0.2em]" data-testid="code-viewer">{lobbyCode}</p>
        <Button className="mt-2 w-full bg-white! text-indigo-900! hover:bg-indigo-100!" onClick={share} data-testid="share-button">
          <FiShare2 aria-hidden="true" /> Andere einladen
        </Button>
        {shareNote && <p role="status" className="mt-3 break-words">{shareNote}</p>}
      </section>

      <section>
        <h2 className="mb-2 text-lg font-bold">{players.length} von 10 sind da</h2>
        <ul className="divide-y divide-slate-200 rounded-2xl bg-white" data-testid="player-list">
          {players.map(player => (
            <li key={player.username} className="flex min-h-12 items-center justify-between gap-3 px-4 py-2">
              <PlayerName player={player} isMe={player.username === me.username} />
              {player.isHost && <span className="shrink-0 rounded-lg bg-indigo-100 px-2 py-1 text-sm font-semibold text-indigo-900">Host</span>}
            </li>
          ))}
        </ul>
      </section>
    </Screen>
  );
};

export default GameLobby;
