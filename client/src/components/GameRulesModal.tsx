import React from 'react';
import Sheet from '@/components/Sheet';
import { HIDDEN_OPERATIONS, OPERATIONS } from '@/operations';

interface GameRulesModalProps {
  open: boolean;
  onClose: () => void;
}

const GameRulesModal: React.FC<GameRulesModalProps> = ({ open, onClose }) => (
  <Sheet open={open} title="Spielregeln" onClose={onClose} testId="game-rules-modal">
    <div className="space-y-6">
      <p>
        Unter euch sind Hochstapler: zwei bei 5 bis 6 Spielern, drei ab 7. Die Agenten wollen einen von ihnen
        herauswählen. Die Hochstapler wollen unentdeckt bleiben.
      </p>
      <ol className="list-decimal space-y-2 pl-5">
        <li>Jeder erfährt geheim sein Team und bekommt eine Operation. Alle erledigen sie gleichzeitig.</li>
        <li>Ihr redet miteinander. Was du verrätst und ob es stimmt, entscheidest du.</li>
        <li>Alle stimmen ab. Wer allein die meisten Stimmen hat, wird herausgewählt.</li>
      </ol>
      <p>
        Trifft es einen Hochstapler, gewinnen die Agenten. Trifft es einen Agenten oder steht es unentschieden,
        gewinnen die Hochstapler. Manche Operationen ändern, wann du persönlich gewinnst.
      </p>
      <section>
        <h3 className="mb-2 text-lg font-bold">Operationen</h3>
        <dl className="divide-y divide-slate-200">
          {Object.entries(OPERATIONS).map(([name, { label, description }]) => (
            <div key={name} className="py-3">
              <dt className="font-semibold">
                {label}
                {HIDDEN_OPERATIONS.includes(name) && <span className="ml-2 text-sm font-normal text-slate-600">für andere geheim</span>}
              </dt>
              <dd className="text-slate-700">{description}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  </Sheet>
);

export default GameRulesModal;
