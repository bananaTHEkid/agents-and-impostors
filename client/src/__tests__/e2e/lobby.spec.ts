import { expect, test } from '@playwright/test';
import { DESKTOP, openLobby, openPage, PHONE } from './players';

test('Falscher Code und ungültiger Name werden auf Deutsch erklärt', async ({ browser }) => {
  const page = await openPage(browser, PHONE);
  await page.getByLabel('Dein Name').fill('Jörg');
  await page.getByLabel('Lobby-Code').fill('zzzzzz');
  await page.getByTestId('join-game-button').click();
  await expect(page.getByRole('alert')).toHaveText('Diese Lobby gibt es nicht. Prüfe den Code.');
  await page.getByLabel('Dein Name').fill('<3');
  await page.getByTestId('create-game-button').click();
  await expect(page.getByRole('alert')).toContainText('2 bis 20 Zeichen');
});

test('Belegter Name wird abgelehnt, der erste Spieler bleibt drin', async ({ browser }) => {
  const { code, players } = await openLobby(browser, ['Jörg', 'Max M']);
  const second = await openPage(browser, DESKTOP, `/?code=${code}`);
  await second.getByLabel('Dein Name').fill('max m');
  await second.getByTestId('join-game-button').click();
  await expect(second.getByRole('alert')).toContainText('heißt schon jemand Max M');
  await expect(players[1].page.getByTestId('game-lobby')).toBeVisible();
});

test('Host lädt neu und bleibt Host, geht er, übernimmt der Nächste', async ({ browser }) => {
  const { players } = await openLobby(browser, ['Jörg', 'Anna', 'Ben', 'Cem', 'Dana', 'Emil']);
  const [host, ...guests] = players;
  await host.page.reload();
  await expect(host.page.getByTestId('start-game-button')).toBeEnabled();
  await host.page.getByTestId('exit-game-button').click();
  await expect(host.page.getByTestId('landing-page')).toBeVisible();
  // Die Gäste sind gleichzeitig beigetreten, also kann jeder von ihnen der Nächste sein.
  await Promise.all(guests.map(({ page }) => expect(page.getByTestId('player-list').getByRole('listitem')).toHaveCount(5)));
  const canStart = await Promise.all(guests.map(({ page }) => page.getByTestId('start-game-button').isVisible()));
  expect(canStart.filter(Boolean)).toHaveLength(1);
  await guests[canStart.indexOf(true)].page.getByTestId('start-game-button').click();
  await Promise.all(guests.map(({ page }) => expect(page.getByTestId('game-room')).toBeVisible()));
});
