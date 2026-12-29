## Operations and game flow (server-facing)

This doc explains how the server assigns teams/operations, reveals them, processes votes, and how to extend the operation set. For high-level gameplay and setup, see the root [ReadMe](../ReadMe.md); for quick links, see [docs index](./README.md).

## Round flow (server view)
1) `start-game`: the host starts with at least 5 connected players. `assignTeamsAndOperations()` picks impostors (`GAME_CONFIG.IMPOSTOR_THRESHOLDS`), gives everybody a different operation and prepares its information.
2) Phase `operation_assignment`: everybody handles their operation at the same time. Operations without a choice show their information right away, the others after `submit-operation`.
3) Phase `voting`: starts as soon as everybody is done. One vote per player, no self-votes.
4) Phase `completed`: a unique highest vote count eliminates one player, a tie eliminates nobody and gives impostors the base win. Team changes apply before the outcome is calculated, personal goals only change their holder's result.
5) `return-to-lobby`: the host brings everybody back into phase `waiting` of the same lobby.

## Seats, reconnects and missing players
- A seat is lobby plus name. `join-lobby` returns an access token, and only that token opens a taken seat again.
- The client joins again after every reconnect and reload. A newer window takes the seat, the older one gets `replaced`.
- A player who leaves on purpose during a round is skipped at once.
- For a player who lost the connection, the clock (`AWAY_AFTER_MS`) only runs while everyone else is done. Phones lock while people talk, so a round must not end just because nobody is connected. If fewer than half are done, the round waits ten times as long.
- Players who were skipped can come back and continue in the current phase.
- The host role moves to the next player who is there, and returns when the lobby's creator returns.

## Data and events
- Client → server, each with an acknowledgement `{ success, error?, temporary? }`: `join-lobby`, `start-game`, `submit-operation { targets }`, `submit-vote { target }`, `return-to-lobby`, `leave-lobby`, `sync`.
- Server → client: `state` (the complete private view of one player, sent after every change, see `ClientState` in `server/src/game-logic/types.ts`) and `replaced`.
- `players` in `state` never contains teams. Hidden operations show as `"hidden"`.

## Operations reference
Defined in `server/src/game-logic/config.ts` (`OPERATIONS`). The other players only see that a hidden operation is secret.

- grudge (hidden): server picks opposing-team target; if that target is eliminated, holder wins.
- infatuation (hidden): ties your win to a random target’s outcome.
- scapegoat (hidden): you only win if voted out.
- sleeper agent (hidden): team flips once on resolution.
- secret tip (hidden): reveal one player’s name and team.
- anonymous tip: reveal one player’s team privately.
- old photographs: reveal two players on the same team (team not stated).
- confession: pick a player; they receive your team confession.
- danish intelligence: pick two; reveal both teams.
- secret intel: server picks two; reveal both teams.
- unfortunate encounter: pick one; both see standardized message about your combined status.
- spy transfer: pick one; silently move the operation holder into the selected player's team.

## Add a new operation (checklist)
1) Add an entry to `OPERATIONS` in `server/src/game-logic/config.ts`: `hidden`, `targetCount` (0, 1 or 2 people to choose) and `prepare`, which returns the message the player sees first.
2) If the player chooses somebody, add `resolve`. It returns the player's new message and, if needed, a `note` for the chosen player.
3) If it changes who wins or a team, set `changesWin` or `changesTeam` and handle it in `calculateResults` or `applyTeamChanges` (`gameService.ts`).
4) Add label and description to `client/src/operations.ts`. The rules sheet lists it automatically.
5) Add tests to `server/src/__tests__/gameLogic.test.ts`.
