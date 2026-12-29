import GameLobby from '@/components/GameLobby';
import GameRoom from '@/components/GameRoom';
import LandingPage from '@/components/LandingPage';
import Screen from '@/components/Screen';
import { Button } from '@/components/ui/button';
import { useGame } from '@/hooks/useGame';
import { useWakeLock } from '@/hooks/useWakeLock';
import { GamePhase } from '@/types';

const App = () => {
  const game = useGame();
  const { session, state, replaced, error, isConnected } = game;
  useWakeLock(!!state);

  if (session && replaced) {
    return (
      <Screen testId="replaced-screen">
        <h1 className="text-2xl font-bold">Du spielst in einem anderen Fenster</h1>
        <p>Es kann immer nur ein Fenster mitspielen.</p>
        <Button onClick={game.takeOver} disabled={!isConnected}>Hier weiterspielen</Button>
      </Screen>
    );
  }

  if (session && !state) {
    return (
      <Screen testId="reconnect-screen" error={error}>
        <h1 className="text-2xl font-bold">Zurück in Lobby {session.lobbyCode} …</h1>
        {error && <Button onClick={() => void game.join(session)} disabled={!isConnected}>Noch einmal versuchen</Button>}
        <Button variant="outline" onClick={() => void game.leave()}>Zur Startseite</Button>
      </Screen>
    );
  }

  if (!state) {
    return <LandingPage isConnected={isConnected} error={error} onCreate={game.create} onJoin={game.join} />;
  }

  const View = state.phase === GamePhase.WAITING ? GameLobby : GameRoom;
  return (
    <View
      state={state}
      isConnected={isConnected}
      error={error}
      startGame={game.startGame}
      submitOperation={game.submitOperation}
      submitVote={game.submitVote}
      returnToLobby={game.returnToLobby}
      leave={game.leave}
    />
  );
};

export default App;
