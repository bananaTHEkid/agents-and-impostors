import { expect, test } from '@playwright/test';
import { doOperation, expectResults, expectVoting, inRoom, openLobby, startGame, voteFor } from './players';

const names = ['Jörg', 'Anna', 'Ben', 'Cem', 'Dana', 'Emil'];

test('Neuladen führt in jeder Phase zurück ins Spiel', async ({ browser }) => {
  const { players } = await openLobby(browser, names);
  const [, anna] = players;
  await startGame(players);
  const role = await anna.page.getByTestId('role-card').innerText();
  await anna.page.reload();
  await expect(anna.page.getByTestId('role-card')).toHaveText(role, { useInnerText: true });
  await Promise.all(players.map(doOperation));
  await expectVoting(players);
  await anna.page.reload();
  await expectVoting([anna]);
  await Promise.all(players.map((player, index) => voteFor(player, names[index === 0 ? 1 : 0])));
  await expectResults(players);
  await anna.page.reload();
  await expectResults([anna]);
});

test('Wer verschwindet oder aussteigt, hält niemanden auf und kann zurückkommen', async ({ browser }) => {
  const { players } = await openLobby(browser, names);
  await startGame(players);
  const [cem, dana] = [players[3], players[4]];
  await cem.page.goto('about:blank');
  await dana.page.getByTestId('exit-game-button').click();
  await dana.page.getByTestId('confirm-leave-button').click();
  const present = players.filter(player => player !== cem && player !== dana);
  await Promise.all(present.map(doOperation));
  await expectVoting(present);

  await dana.page.getByTestId('resume-button').click();
  await expect(inRoom(dana.page)).toBeVisible();
  await Promise.all([...present, dana].map((player, index) => voteFor(player, names[index === 0 ? 1 : 0])));
  await expectResults([...present, dana]);
});
