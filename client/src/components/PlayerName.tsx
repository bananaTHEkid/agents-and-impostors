import React from 'react';
import type { Player } from '@/types';

/** Name mit den Hinweisen, die für alle sichtbar sind. */
const PlayerName: React.FC<{ player: Player; isMe: boolean }> = ({ player, isMe }) => (
  <span className="min-w-0 break-words">
    <span className="font-semibold">{player.username}</span>
    {isMe && <span className="text-slate-600"> (du)</span>}
    {!player.connected && <span className="text-slate-600"> ist offline</span>}
  </span>
);

export default PlayerName;
