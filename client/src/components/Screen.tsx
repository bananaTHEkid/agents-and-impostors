import React, { useEffect, useState } from 'react';
import { FiHelpCircle, FiLogOut } from 'react-icons/fi';
import GameRulesModal from '@/components/GameRulesModal';
import Sheet from '@/components/Sheet';
import { Button } from '@/components/ui/button';

interface ScreenProps {
  testId: string;
  /** Fester Bereich am unteren Rand, in Reichweite des Daumens. */
  footer?: React.ReactNode;
  error?: string;
  offline?: boolean;
  /** Text der Rückfrage. Ohne Rückfrage geht es sofort raus. */
  leaveQuestion?: string;
  onLeave?: () => void;
  children: React.ReactNode;
}

const iconButton =
  'flex h-12 w-12 items-center justify-center rounded-xl text-2xl hover:bg-indigo-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white';

/** Gemeinsamer Rahmen aller Ansichten: Kopfzeile, Inhalt, Aktionsleiste. */
const Screen: React.FC<ScreenProps> = ({ testId, footer, error, offline, leaveQuestion, onLeave, children }) => {
  const [showRules, setShowRules] = useState(false);
  const [askLeave, setAskLeave] = useState(false);

  // Eine neue Ansicht beginnt oben, auch wenn die vorige weit gescrollt war.
  useEffect(() => { window.scrollTo(0, 0); }, []);

  return (
    <div className="flex min-h-dvh flex-col" data-testid={testId}>
      <header className="sticky top-0 z-20 bg-indigo-700 pt-[env(safe-area-inset-top)] text-white">
        <div className="mx-auto flex h-14 w-full max-w-xl items-center justify-between pl-4 pr-1 sm:pr-4">
          <span className="text-xl font-bold">Triple</span>
          <div className="flex">
            <button type="button" className={iconButton} onClick={() => setShowRules(true)} aria-label="Spielregeln" data-testid="game-rules-button">
              <FiHelpCircle aria-hidden="true" />
            </button>
            {onLeave && (
              <button
                type="button"
                className={iconButton}
                onClick={() => (leaveQuestion ? setAskLeave(true) : onLeave())}
                aria-label="Verlassen"
                data-testid="exit-game-button"
              >
                <FiLogOut aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
        {offline && (
          <p role="status" className="bg-amber-200 px-4 py-2 text-center text-amber-950">
            Keine Verbindung. Du kommst automatisch zurück.
          </p>
        )}
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 px-4 py-5">
        {error && (
          <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-rose-900">{error}</p>
        )}
        {children}
      </main>

      {footer && (
        <footer className="sticky bottom-0 z-10 border-t border-indigo-200 bg-white pb-[env(safe-area-inset-bottom)]">
          <div className="mx-auto flex w-full max-w-xl flex-col gap-2 px-4 py-3">{footer}</div>
        </footer>
      )}

      <GameRulesModal open={showRules} onClose={() => setShowRules(false)} />
      <Sheet
        open={askLeave}
        title="Spiel verlassen?"
        onClose={() => setAskLeave(false)}
        testId="leave-dialog"
        footer={(
          <div className="flex flex-col gap-2">
            <Button onClick={() => { setAskLeave(false); onLeave?.(); }} data-testid="confirm-leave-button">Verlassen</Button>
            <Button variant="ghost" onClick={() => setAskLeave(false)}>Weiterspielen</Button>
          </div>
        )}
      >
        <p>{leaveQuestion}</p>
      </Sheet>
    </div>
  );
};

export default Screen;
