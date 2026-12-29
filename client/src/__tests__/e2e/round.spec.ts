import { expect, test } from '@playwright/test';
import { DESKTOP, doOperation, expectFits, expectResults, expectVoting, openLobby, PHONE, SMALL_PHONE, startGame, voteFor } from './players';

test('Zwei Runden am Handy und am Desktop, alles bleibt erreichbar', async ({ browser }) => {
  test.setTimeout(90_000);
  const names = ['Jörg', 'Anna-Lena', 'Max M', 'Maximilian von Bergen'.slice(0, 20), 'Zoë', 'Cem', 'Dana', 'Emil'];
  const devices = [SMALL_PHONE, PHONE, DESKTOP];
  const { players } = await openLobby(browser, names, index => devices[index % 3]);
  const shown = players.slice(0, 3);
  const fits = async () => { for (const { page } of shown) await expectFits(page); };

  for (let round = 0; round < 2; round++) {
    await fits();
    await startGame(players);
    await fits();
    await Promise.all(players.map(doOperation));
    await expectVoting(players);
    await fits();
    await Promise.all(players.map((player, index) => voteFor(player, names[index === 1 ? 0 : 1])));
    await expectResults(players);
    await fits();
    await expect(players[2].page.getByTestId('result-summary')).toContainText('Anna-Lena wurde herausgewählt');
    await players[0].page.getByTestId('play-again-button').click();
    await Promise.all(players.map(({ page }) => expect(page.getByTestId('game-lobby')).toBeVisible()));
  }
});
