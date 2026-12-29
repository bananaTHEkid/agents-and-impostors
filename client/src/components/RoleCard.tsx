import React, { useState } from 'react';
import { FiEye, FiEyeOff } from 'react-icons/fi';
import { OPERATIONS, TEAM_NAME, operationLabel } from '@/operations';
import type { Me } from '@/types';

const GOAL = {
  agent: 'Finde heraus, wer ein Hochstapler ist, und wähle ihn heraus.',
  impostor: 'Bleib unentdeckt und lenke den Verdacht auf einen Agenten.',
};

/**
 * Alles, was nur dieser Spieler wissen darf. Lässt sich verdecken, weil beim
 * Spielen oft jemand direkt daneben sitzt.
 */
const RoleCard: React.FC<{ me: Me; startOpen: boolean }> = ({ me, startOpen }) => {
  const [open, setOpen] = useState(startOpen);
  const { team, operation, notes } = me;
  const Icon = open ? FiEyeOff : FiEye;

  return (
    <section className="rounded-2xl bg-indigo-950 text-white" data-testid="role-card">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl px-5 text-left font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
      >
        <span>{open ? 'Nur für dich' : 'Deine Rolle ansehen'}</span>
        <span className="flex items-center gap-2 text-indigo-200">
          {open && 'Verdecken'}
          <Icon aria-hidden="true" className="text-xl" />
        </span>
      </button>
      {open && (
        <div className="space-y-4 px-5 pb-5">
          <div>
            <p className="text-2xl font-bold" data-testid="my-team">
              {team === 'unknown' || !team ? 'Dein Team bleibt geheim' : `Du bist ${TEAM_NAME[team]}`}
            </p>
            {team && team !== 'unknown' && operation && !OPERATIONS[operation.name]?.replacesGoal && (
              <p className="mt-1 text-indigo-100">{GOAL[team]}</p>
            )}
          </div>
          {operation && (
            <div className="border-t border-indigo-800 pt-4" data-testid="my-operation">
              <p className="font-bold">Operation: {operationLabel(operation.name)}</p>
              <p className="mt-1 break-words">{operation.message}</p>
            </div>
          )}
          {notes.map(note => (
            <p key={note} className="break-words border-t border-indigo-800 pt-4" data-testid="role-note">{note}</p>
          ))}
        </div>
      )}
    </section>
  );
};

export default RoleCard;
