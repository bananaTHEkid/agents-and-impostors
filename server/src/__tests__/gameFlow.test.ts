process.env.AWAY_AFTER_MS = '250';
process.env.DESERTED_AFTER_MS = '700';

import { AddressInfo } from 'net';
import { createServer, Server } from 'http';
import { io as connect, Socket } from 'socket.io-client';
import request from 'supertest';
import app from '../app';
import { getDB, initDB } from '../db/db';
import { ClientState } from '../game-logic/types';
import { setupSocket } from '../socket';

jest.setTimeout(10_000);

let server: Server;
let url: string;
let io: Awaited<ReturnType<typeof setupSocket>>;
const open: Player[] = [];

beforeAll(async () => {
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
  await initDB(true);
  server = createServer(app);
  io = await setupSocket(server);
  await new Promise<void>(resolve => server.listen(0, resolve));
  url = `http://localhost:${(server.address() as AddressInfo).port}`;
});

afterEach(() => { open.splice(0).forEach(player => player.socket.close()); });
afterAll(() => new Promise<void>(resolve => { io.close(() => resolve()); }));

const until = async (condition: () => boolean, what: string, ms = 3000) => {
  const end = Date.now() + ms;
  while (!condition()) {
    if (Date.now() > end) throw new Error(`Nicht eingetreten: ${what}`);
    await new Promise(resolve => setTimeout(resolve, 10));
  }
};

const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

class Player {
  socket!: Socket;
  state!: ClientState;
  replaced = false;
  constructor(public name: string, public code: string, public token?: string) { open.push(this); }

  send = (event: string, data: object = {}): Promise<any> => new Promise(resolve => this.socket.emit(event, data, resolve));

  async join() {
    this.socket = connect(url, { transports: ['websocket'], forceNew: true, reconnection: false });
    this.socket.on('state', state => { this.state = state; });
    this.socket.on('replaced', () => { this.replaced = true; });
    const reply = await this.send('join-lobby', { username: this.name, lobbyCode: this.code, accessToken: this.token });
    if (reply.success) {
      this.token = reply.accessToken;
      await until(() => !!this.state, 'erster Zustand');
    }
    return reply;
  }

  /** Verbindung reißt ab, ohne dass jemand auf „Verlassen“ tippt. */
  drop() { this.socket.disconnect(); }

  async operate() {
    const { operation } = this.state.me;
    const targets = this.state.players.map(({ username }) => username).filter(name => name !== this.name).slice(0, operation!.targetCount);
    return this.send('submit-operation', { targets });
  }

  async vote(target?: string) {
    return this.send('submit-vote', { target: target ?? this.state.players.find(({ username }) => username !== this.name)!.username });
  }
}

async function lobby(count: number, name = 'Spieler') {
  const created = await request(app).post('/create-lobby').send({ username: `${name} 1` });
  const players = [new Player(`${name} 1`, created.body.lobbyCode, created.body.accessToken)];
  for (let index = 2; index <= count; index++) players.push(new Player(`${name} ${index}`, created.body.lobbyCode));
  for (const player of players) expect((await player.join()).success).toBe(true);
  return players;
}

async function comeBack({ name, code, token }: Player) {
  const player = new Player(name, code, token);
  expect((await player.join()).success).toBe(true);
  return player;
}

const allIn = (players: Player[], phase: string) => until(() => players.every(player => player.state.phase === phase), `Phase ${phase}`);

async function playRound(players: Player[]) {
  await players[0].send('start-game');
  await allIn(players, 'operation_assignment');
  await Promise.all(players.map(player => player.operate()));
  await allIn(players, 'voting');
  await Promise.all(players.map(player => player.vote()));
  await allIn(players, 'completed');
}

describe('Ablauf', () => {
  it.each([5, 7, 10])('spielt mit %i Spielern zwei Runden in derselben Lobby', async count => {
    const players = await lobby(count);
    for (let round = 0; round < 2; round++) {
      await playRound(players);
      expect(players[1].state.results!.players).toHaveLength(count);
      expect((await players[1].send('return-to-lobby')).success).toBe(false);
      await players[0].send('return-to-lobby');
      await allIn(players, 'waiting');
      expect(players[1].state).toMatchObject({ results: null, me: { team: null, operation: null, vote: null, notes: [] } });
    }
  });

  it('verträgt doppeltes Tippen auf jeden Knopf', async () => {
    const players = await lobby(6);
    const twice = (action: (player: Player) => Promise<any>) =>
      Promise.all(players.flatMap(player => [action(player), action(player)]));
    await Promise.all([players[0].send('start-game'), players[0].send('start-game')]);
    await allIn(players, 'operation_assignment');
    const operations = players.map(player => player.state.me.operation!.name);
    expect((await twice(player => player.operate())).every(({ success }) => success)).toBe(true);
    await allIn(players, 'voting');
    expect(players.map(player => player.state.me.operation!.name)).toEqual(operations);
    expect((await twice(player => player.vote())).every(({ success }) => success)).toBe(true);
    await allIn(players, 'completed');
    expect(Object.keys(players[0].state.results!.votes)).toHaveLength(6);
  });

  it('startet erst ab 5 Spielern und nur durch den Host', async () => {
    const players = await lobby(4);
    expect((await players[0].send('start-game')).error).toMatch('mindestens 5');
    const fifth = new Player('Nummer 5', players[0].code);
    await fifth.join();
    expect((await fifth.send('start-game')).error).toBe('Das kann nur der Host.');
    expect((await players[0].send('start-game')).success).toBe(true);
  });

  it('prüft Ziele und Stimmen', async () => {
    const players = await lobby(5);
    await players[0].send('start-game');
    await allIn(players, 'operation_assignment');
    expect((await players[0].vote()).error).toBe('Gerade wird nicht abgestimmt.');
    const chooser = players.find(player => player.state.me.operation!.targetCount > 0)!;
    for (const targets of [undefined, [], [chooser.name], ['Fremder'], [chooser.name, 'Fremder']]) {
      expect((await chooser.send('submit-operation', { targets })).success).toBe(false);
    }
    await Promise.all(players.map(player => player.operate()));
    await allIn(players, 'voting');
    expect((await players[0].vote(players[0].name)).success).toBe(false);
    expect((await players[0].vote('Fremder')).success).toBe(false);
  });

  it('zeigt niemandem fremde Teams oder geheime Operationen', async () => {
    const players = await lobby(10);
    await players[0].send('start-game');
    await allIn(players, 'operation_assignment');
    const visible = JSON.stringify(players[0].state.players);
    expect(visible).not.toMatch(/agent"|impostor|team|grudge|scapegoat|infatuation|sleeper|secret tip/);
    expect(visible).toMatch('hidden');
  });
});

describe('Verbindungsabbrüche', () => {
  it('bringt jemanden nach dem Neuladen in jeder Phase an denselben Platz zurück', async () => {
    const players = await lobby(5);
    const reload = async (index: number) => {
      const { me } = players[index].state;
      players[index].drop();
      players[index] = new Player(players[index].name, players[index].code, players[index].token);
      expect((await players[index].join()).success).toBe(true);
      expect(players[index].state.me).toEqual(me);
    };
    await reload(1);
    await players[0].send('start-game');
    await allIn(players, 'operation_assignment');
    await reload(1);
    await Promise.all(players.map(player => player.operate()));
    await allIn(players, 'voting');
    await reload(1);
    await Promise.all(players.map(player => player.vote()));
    await allIn(players, 'completed');
    await reload(1);
    expect(players[1].state.results).toEqual(players[0].state.results);
  });

  it('überspringt Weggebliebene in beiden Phasen, das Spiel läuft zu Ende', async () => {
    const players = await lobby(6);
    await players[0].send('start-game');
    await allIn(players, 'operation_assignment');
    const away = players.splice(2, 1)[0];
    away.drop();
    await Promise.all(players.map(player => player.operate()));
    await until(() => players[0].state.players.find(({ username }) => username === away.name)!.connected === false, 'offline sichtbar');
    expect(players[0].state.phase).toBe('operation_assignment');
    await allIn(players, 'voting');
    const alsoAway = players.pop()!;
    alsoAway.drop();
    await Promise.all(players.map(player => player.vote()));
    await allIn(players, 'completed');
  });

  it('lässt Übersprungene nach der Rückkehr weiterspielen', async () => {
    const players = await lobby(6);
    await players[0].send('start-game');
    await allIn(players, 'operation_assignment');
    const [away] = players.splice(2, 1);
    away.drop();
    await Promise.all(players.map(player => player.operate()));
    await allIn(players, 'voting');
    expect(players[0].state.players[2].absent).toBe(true);
    const back = await comeBack(away);
    await until(() => !players[0].state.players[2].absent, 'wieder da');
    await Promise.all(players.map(player => player.vote()));
    expect(players[0].state.phase).toBe('voting');
    await back.vote();
    await allIn([...players, back], 'completed');
  });

  it('beendet die Abstimmung nicht, weil beim Reden alle Handys gesperrt sind', async () => {
    const players = await lobby(6);
    await players[0].send('start-game');
    await allIn(players, 'operation_assignment');
    await Promise.all(players.map(player => player.operate()));
    await allIn(players, 'voting');
    players.forEach(player => player.drop());
    await pause(350);
    for (let index = 0; index < players.length; index++) {
      players[index] = await comeBack(players[index]);
      expect(players[index].state.phase).toBe('voting');
      await players[index].vote();
      if (index === 0) await pause(400);
    }
    await allIn(players, 'completed');
    expect(Object.keys(players[0].state.results!.votes)).toHaveLength(6);
  });

  it('wartet auch dann nicht ewig, wenn die meisten verschwinden', async () => {
    const players = await lobby(5);
    await players[0].send('start-game');
    await allIn(players, 'operation_assignment');
    players.splice(2).forEach(player => player.drop());
    await Promise.all(players.map(player => player.operate()));
    await until(() => players[0].state.phase === 'voting', 'Abstimmung', 4000);
  });

  it('gibt den Host nach der Runde weiter, wenn er schon während der Runde verschwand', async () => {
    const players = await lobby(6);
    await players[0].send('start-game');
    await allIn(players, 'operation_assignment');
    players.shift()!.drop();
    await Promise.all(players.map(player => player.operate()));
    await allIn(players, 'voting');
    await Promise.all(players.map(player => player.vote()));
    await allIn(players, 'completed');
    await until(() => players[0].state.me.isHost, 'neuer Host');
    expect((await players[0].send('return-to-lobby')).success).toBe(true);
  });

  it('wartet nicht auf jemanden, der die Runde verlässt', async () => {
    const players = await lobby(6);
    await players[0].send('start-game');
    await allIn(players, 'operation_assignment');
    await players.splice(3, 1)[0].send('leave-lobby');
    await Promise.all(players.map(player => player.operate()));
    await allIn(players, 'voting');
  });

  it('behält die Lobby, wenn der Host allein kurz weg ist, und gibt ihm die Rolle zurück', async () => {
    const [host] = await lobby(1);
    host.drop();
    await new Promise(resolve => setTimeout(resolve, 350));
    const friend = new Player('Freund', host.code);
    expect((await friend.join()).success).toBe(true);
    expect(friend.state.me.isHost).toBe(true);
    const back = new Player(host.name, host.code, host.token);
    await back.join();
    await until(() => !friend.state.me.isHost && back.state.me.isHost, 'Host ist zurück');
  });

  it('gibt den Host weiter, wenn er geht', async () => {
    const players = await lobby(6);
    await players.shift()!.send('leave-lobby');
    await until(() => players[0].state.me.isHost, 'neuer Host');
    expect((await players[0].send('start-game')).success).toBe(true);
  });

  it('löscht verlassene Lobbys', async () => {
    const [host] = await lobby(1);
    host.drop();
    await new Promise(resolve => setTimeout(resolve, 900));
    expect((await new Player('Zu spät', host.code).join()).error).toMatch('gibt es nicht');
    expect(await getDB().get('SELECT COUNT(*) AS n FROM lobbies WHERE lobby_code = ?', [host.code])).toEqual({ n: 0 });
  });
});

describe('Plätze', () => {
  it('schützt einen belegten Namen, egal wie er geschrieben ist', async () => {
    const players = await lobby(5);
    for (const token of [undefined, 'falsch', players[2].token]) {
      expect((await new Player(players[1].name.toUpperCase(), players[1].code, token).join()).error).toMatch('Nimm einen anderen Namen');
    }
    expect(players[1].socket.connected).toBe(true);
  });

  it('trennt gleiche Namen in verschiedenen Lobbys', async () => {
    const [first, second] = [await lobby(5, 'Max'), await lobby(5, 'Max')];
    await Promise.all([playRound(first), playRound(second)]);
    expect(first[1].replaced || second[1].replaced).toBe(false);
  });

  it('lässt nur das neueste Fenster weiterspielen', async () => {
    const players = await lobby(5);
    const newer = new Player(players[1].name, players[1].code, players[1].token);
    await newer.join();
    await until(() => players[1].replaced, 'altes Fenster informiert');
    expect((await players[1].send('leave-lobby')).success).toBe(false);
    expect(newer.state.players).toHaveLength(5);
  });

  it('lässt Fremde nichts auslösen und niemanden in laufende Runden', async () => {
    const players = await lobby(5);
    await players[0].send('start-game');
    const stranger = new Player('Fremder', players[0].code);
    expect((await stranger.join()).error).toMatch('läuft gerade eine Runde');
    for (const event of ['return-to-lobby', 'start-game', 'submit-vote', 'submit-operation', 'leave-lobby']) {
      expect((await stranger.send(event, { lobbyCode: players[0].code, username: players[0].name })).success).toBe(false);
    }
    expect(players[0].state.phase).toBe('operation_assignment');
  });

  it('begrenzt die Lobby auf 10 Spieler', async () => {
    const players = await lobby(10);
    expect((await new Player('Elf', players[0].code).join()).error).toMatch('voll');
  });

  it('meldet ungültige Namen auf Deutsch', async () => {
    const response = await request(app).post('/create-lobby').send({ username: '!' });
    expect(response.status).toBe(400);
    expect(response.body.error).toMatch('2 bis 20 Zeichen');
  });
});
