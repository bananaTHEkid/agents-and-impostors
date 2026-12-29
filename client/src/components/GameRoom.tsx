import React, { useState } from 'react';
import PlayerPicker from '@/components/PlayerPicker';
import Results from '@/components/Results';
import RoleCard from '@/components/RoleCard';
import Screen from '@/components/Screen';
import { Button } from '@/components/ui/button';
import { usePending } from '@/hooks/usePending';
import { operationLabel } from '@/operations';
import { GamePhase, type GameScreenProps, type Player } from '@/types';

/** Sagt, auf wen gewartet wird, damit niemand rätseln muss, warum es nicht weitergeht. */
const waitingFor = (players: Player[]) => {
  const missing = players.filter(player => !player.done && !player.absent);
  const open = missing.map(player => player.username);
  if (open.length === 0) return 'Gleich geht es weiter.';
  const hint = missing.every(player => !player.connected) ? ' Wer offline bleibt, wird übersprungen.' : '';
  if (open.length > 3) return `Warte auf ${open.length} andere.${hint}`;
  return `Warte auf ${open.length === 1 ? open[0] : `${open.slice(0, -1).join(', ')} und ${open[open.length - 1]}`}.${hint}`;
};

const detailOf = ({ operation, connected, absent }: Player) => {
  const label = operation === 'hidden' ? 'Geheime Operation' : operationLabel(operation);
  return absent ? `${label}, nicht mehr dabei` : connected ? label : `${label}, offline`;
};

const PHASE_KEY = (props: GameScreenProps) => `${props.state.lobbyCode}-${props.state.phase}`;

const OperationPhase: React.FC<GameScreenProps> = ({ state, isConnected, error, submitOperation, leave }) => {
  const { me, players } = state;
  const operation = me.operation!;
  const [targets, setTargets] = useState<string[]>([]);
  const [pending, run] = usePending();
  const missing = operation.targetCount - targets.length;

  return (
    <Screen
      testId="game-room"
      error={error}
      offline={!isConnected}
      onLeave={leave}
      leaveQuestion="Die anderen spielen ohne dich weiter. Über die Startseite kannst du zurückkommen, solange die Runde läuft."
      footer={operation.done
        ? <p role="status" className="py-2 text-center">{waitingFor(players)}</p>
        : (
          <Button onClick={() => run(() => submitOperation(targets))} disabled={missing > 0 || pending || !isConnected} data-testid="operation-submit">
            {missing > 0 ? `Wähle ${missing === 1 ? (operation.targetCount === 2 ? 'noch eine Person' : 'eine Person') : 'zwei Personen'}` : operation.targetCount ? 'Auswahl bestätigen' : 'Verstanden'}
          </Button>
        )}
    >
      <h1 className="text-2xl font-bold">{operation.done ? 'Merk dir, was du weißt' : 'Deine Rolle in dieser Runde'}</h1>
      <RoleCard me={me} startOpen />
      {!operation.done && operation.targetCount > 0 && (
        <PlayerPicker
          label="Personen für deine Operation"
          options={players.filter(player => player.username !== me.username).map(({ username }) => ({ username }))}
          selected={targets}
          max={operation.targetCount}
          disabled={pending}
          onChange={setTargets}
        />
      )}
    </Screen>
  );
};

const VotingPhase: React.FC<GameScreenProps> = ({ state, isConnected, error, submitVote, leave }) => {
  const { me, players } = state;
  const [selected, setSelected] = useState<string[]>([]);
  const [pending, run] = usePending();
  const hasVoted = !!me.vote;

  return (
    <Screen
      testId="game-room"
      error={error}
      offline={!isConnected}
      onLeave={leave}
      leaveQuestion="Die anderen stimmen ohne dich ab. Über die Startseite kannst du zurückkommen, solange die Runde läuft."
      footer={hasVoted
        ? <p role="status" className="py-2 text-center">Du hast für {me.vote} gestimmt. {waitingFor(players)}</p>
        : (
          <Button onClick={() => run(() => submitVote(selected[0]))} disabled={!selected.length || pending || !isConnected} data-testid="confirm-vote-button">
            <span className="min-w-0 break-words">{selected.length ? `Für ${selected[0]} stimmen` : 'Wähle eine Person'}</span>
          </Button>
        )}
    >
      <div>
        <h1 className="text-2xl font-bold">Wer ist ein Hochstapler?</h1>
        <p className="mt-1 text-slate-700">Redet zuerst miteinander. Stimme ab, wenn du dir sicher bist. Deine Stimme lässt sich nicht ändern.</p>
      </div>
      <RoleCard me={me} startOpen={false} />
      <PlayerPicker
        label="Abstimmung"
        options={players.filter(player => player.username !== me.username).map(player => ({
          username: player.username,
          detail: detailOf(player),
          status: player.done ? 'hat gestimmt' : undefined,
        }))}
        selected={me.vote ? [me.vote] : selected}
        max={1}
        disabled={hasVoted || pending}
        onChange={setSelected}
      />
    </Screen>
  );
};

/** Jede Phase ist eine eigene Ansicht und beginnt ohne alte Auswahl. */
const GameRoom: React.FC<GameScreenProps> = props => {
  const key = PHASE_KEY(props);
  switch (props.state.phase) {
    case GamePhase.OPERATION_ASSIGNMENT: return <OperationPhase key={key} {...props} />;
    case GamePhase.VOTING: return <VotingPhase key={key} {...props} />;
    default: return <Results key={key} {...props} />;
  }
};

export default GameRoom;
