import React from 'react';
import { FiCheck } from 'react-icons/fi';

export interface PickOption {
  username: string;
  detail?: string;
  status?: string;
}

interface PlayerPickerProps {
  label: string;
  options: PickOption[];
  selected: string[];
  /** Bei 1 ersetzt ein neuer Tipp die Auswahl. */
  max: number;
  disabled?: boolean;
  onChange: (selected: string[]) => void;
}

/** Liste zum Antippen von einer oder zwei Personen. */
const PlayerPicker: React.FC<PlayerPickerProps> = ({ label, options, selected, max, disabled, onChange }) => {
  const toggle = (username: string) => {
    if (selected.includes(username)) onChange(selected.filter(name => name !== username));
    else onChange([...selected, username].slice(-max));
  };

  return (
    <ul className="flex flex-col gap-2" aria-label={label}>
      {options.map(({ username, detail, status }) => {
        const isSelected = selected.includes(username);
        return (
          <li key={username}>
            <button
              type="button"
              disabled={disabled}
              aria-pressed={isSelected}
              aria-label={username}
              onClick={() => toggle(username)}
              className={`flex min-h-14 w-full items-center gap-3 rounded-xl border-2 px-4 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed ${
                isSelected ? 'border-indigo-700 bg-indigo-100' : 'border-transparent bg-white'
              }`}
            >
              <span
                aria-hidden="true"
                className={`flex h-6 w-6 shrink-0 items-center justify-center border-2 ${max === 1 ? 'rounded-full' : 'rounded-md'} ${
                  isSelected ? 'border-indigo-700 bg-indigo-700 text-white' : 'border-slate-400'
                }`}
              >
                {isSelected && <FiCheck />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block break-words font-semibold">{username}</span>
                {detail && <span className="block text-sm text-slate-700">{detail}</span>}
              </span>
              {status && <span className="shrink-0 text-sm text-slate-700">{status}</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
};

export default PlayerPicker;
