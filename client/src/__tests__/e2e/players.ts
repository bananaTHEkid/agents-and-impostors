import { devices, expect, type Browser, type BrowserContextOptions, type Page } from '@playwright/test';

export const PHONE: BrowserContextOptions = devices['Pixel 7'];
export const SMALL_PHONE: BrowserContextOptions = devices['iPhone SE'];
export const DESKTOP: BrowserContextOptions = { viewport: { width: 1366, height: 768 } };

export interface TestPlayer { name: string; page: Page }

export const inRoom = (page: Page) => page.getByTestId('game-room');

export async function openPage(browser: Browser, device: BrowserContextOptions, path = '/'): Promise<Page> {
  const page = await (await browser.newContext(device)).newPage();
  await page.goto(path);
  return page;
}

/** Öffnet eine Lobby und lässt alle weiteren Spieler über den Einladungslink beitreten. */
export async function openLobby(browser: Browser, names: string[], deviceOf: (index: number) => BrowserContextOptions = () => PHONE) {
  const host = await openPage(browser, deviceOf(0));
  await host.getByLabel('Dein Name').fill(names[0]);
  await host.getByTestId('create-game-button').click();
  const code = (await host.getByTestId('code-viewer').innerText()).trim();
  const guests = await Promise.all(names.slice(1).map(async (name, index) => {
    const page = await openPage(browser, deviceOf(index + 1), `/?code=${code}`);
    await page.getByLabel('Dein Name').fill(name);
    await page.getByTestId('join-game-button').click();
    await expect(page.getByTestId('game-lobby')).toBeVisible();
    return { name, page };
  }));
  const players: TestPlayer[] = [{ name: names[0], page: host }, ...guests];
  await expect(host.getByTestId('player-list').getByRole('listitem')).toHaveCount(names.length);
  return { code, players };
}

export async function startGame(players: TestPlayer[]) {
  await players[0].page.getByTestId('start-game-button').click();
  await Promise.all(players.map(({ page }) => expect(page.getByTestId('operation-submit')).toBeVisible()));
}

export async function doOperation({ page }: TestPlayer) {
  const options = page.getByRole('list', { name: 'Personen für deine Operation' }).getByRole('button');
  const submit = page.getByTestId('operation-submit');
  for (let index = 0; await submit.isDisabled(); index++) await options.nth(index).click();
  await submit.click();
  await expect(submit).toBeHidden();
}

export async function voteFor({ page }: TestPlayer, target: string) {
  await page.getByRole('list', { name: 'Abstimmung' }).getByRole('button', { name: target, exact: true }).click();
  await page.getByTestId('confirm-vote-button').click();
}

export const expectVoting = (players: TestPlayer[]) =>
  Promise.all(players.map(({ page }) => expect(page.getByRole('heading', { name: 'Wer ist ein Hochstapler?' })).toBeVisible()));

export const expectResults = (players: TestPlayer[]) =>
  Promise.all(players.map(({ page }) => expect(page.getByTestId('result-summary')).toBeVisible()));

/** Alles muss erreichbar sein: nichts ragt seitlich oder nach oben hinaus, der Hauptknopf ist sofort sichtbar. */
export async function expectFits(page: Page) {
  const layout = await page.evaluate(() => {
    window.scrollTo(0, 0);
    const box = (selector: string) => document.querySelector(selector)?.getBoundingClientRect();
    return {
      width: document.documentElement.scrollWidth <= window.innerWidth,
      header: Math.round(box('header')!.top),
      footerBottom: Math.round(box('footer')?.bottom ?? 0) <= window.innerHeight,
      smallButtons: [...document.querySelectorAll('button')].filter(button => button.getBoundingClientRect().height < 44).map(button => button.textContent),
    };
  });
  expect(layout).toEqual({ width: true, header: 0, footerBottom: true, smallButtons: [] });
}
