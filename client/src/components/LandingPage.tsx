import React, { useState } from 'react';
import Screen from '@/components/Screen';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { invitedCode, loadDeviceSession, loadName } from '@/session';
import type { Session } from '@/types';

export interface LandingPageProps {
  isConnected: boolean;
  error: string;
  onCreate: (username: string) => Promise<void>;
  onJoin: (seat: { lobbyCode: string; username: string } | Session) => Promise<void>;
}

const LandingPage: React.FC<LandingPageProps> = ({ isConnected, error, onCreate, onJoin }) => {
  const [invited] = useState(invitedCode);
  const [lastSession] = useState(loadDeviceSession);
  const [username, setUsername] = useState(loadName);
  const [lobbyCode, setLobbyCode] = useState(invited);
  const [hint, setHint] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (action: () => Promise<void>) => {
    setHint('');
    setBusy(true);
    await action();
    setBusy(false);
  };

  const requireName = () => {
    if (username.trim()) return true;
    setHint('Gib zuerst deinen Namen ein.');
    return false;
  };

  const handleJoin = (event: React.FormEvent) => {
    event.preventDefault();
    if (!requireName()) return;
    if (lobbyCode.trim().length !== 6) {
      setHint('Der Lobby-Code hat 6 Zeichen.');
      return;
    }
    void run(() => onJoin({ lobbyCode: lobbyCode.trim().toUpperCase(), username: username.trim() }));
  };

  const handleCreate = () => { if (requireName()) void run(() => onCreate(username.trim())); };

  const disabled = busy || !isConnected;

  return (
    <Screen testId="landing-page" error={hint || error}>
      <h1 className="text-3xl font-bold">{invited ? 'Du bist eingeladen' : 'Wer von euch blufft?'}</h1>
      <p className="-mt-3 text-slate-700">
        {invited ? 'Gib deinen Namen ein und tritt der Lobby bei.' : 'Triple ist ein Bluffspiel für 5 bis 10 Leute, jeder am eigenen Handy.'}
      </p>

      {!isConnected && <p role="status" className="rounded-xl bg-amber-100 px-4 py-3 text-amber-950">Verbinde mit dem Server …</p>}

      {lastSession && !invited && (
        <Button variant="outline" disabled={disabled} onClick={() => void run(() => onJoin(lastSession))} data-testid="resume-button">
          Zurück in Lobby {lastSession.lobbyCode} als {lastSession.username}
        </Button>
      )}

      <form onSubmit={handleJoin} className="flex flex-col gap-4" noValidate>
        <div className="space-y-1">
          <Label htmlFor="username">Dein Name</Label>
          <Input
            id="username"
            value={username}
            onChange={event => setUsername(event.target.value)}
            maxLength={20}
            autoComplete="nickname"
            autoCapitalize="words"
            enterKeyHint="go"
            disabled={busy}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="lobbyCode">Lobby-Code</Label>
          <Input
            id="lobbyCode"
            value={lobbyCode}
            onChange={event => setLobbyCode(event.target.value.toUpperCase())}
            maxLength={6}
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            disabled={busy}
          />
        </div>
        <Button type="submit" disabled={disabled} data-testid="join-game-button">Beitreten</Button>
      </form>

      {!invited && (
        <div className="border-t border-indigo-200 pt-5">
          <p className="mb-3 text-slate-700">Noch keine Lobby? Mach eine auf und lade die anderen ein.</p>
          <Button variant="outline" className="w-full" disabled={disabled} onClick={handleCreate} data-testid="create-game-button">
            Neue Lobby öffnen
          </Button>
        </div>
      )}
    </Screen>
  );
};

export default LandingPage;
