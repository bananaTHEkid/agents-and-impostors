import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import apiClient from '@/services/api';
import { GamePhase } from '@/types';
import { FakeSocket, gameState, renderApp, rememberSeat, seat } from '../utils/game';

const nameField = () => screen.getByLabelText('Dein Name');
const codeField = () => screen.getByLabelText('Lobby-Code');

afterEach(() => { vi.restoreAllMocks(); });

describe('Startseite', () => {
  it('tritt mit Name und Code bei, Kleinschreibung ist egal', async () => {
    const { socket, push } = renderApp();
    await userEvent.type(nameField(), 'Jörg ');
    await userEvent.type(codeField(), 'abc234{Enter}');
    expect(socket.sentTo('join-lobby')).toEqual([{ username: 'Jörg', lobbyCode: 'ABC234' }]);
    await push(gameState(GamePhase.WAITING));
    expect(screen.getByTestId('game-lobby')).toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem('triple.session')!)).toEqual(seat);
  });

  it('öffnet eine Lobby und tritt ihr sofort bei', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: seat });
    const { socket } = renderApp();
    await userEvent.type(nameField(), 'Jörg');
    await userEvent.click(screen.getByTestId('create-game-button'));
    expect(post).toHaveBeenCalledWith('/create-lobby', { username: 'Jörg' });
    await waitFor(() => expect(socket.sentTo('join-lobby')).toEqual([seat]));
  });

  it('sagt, was fehlt', async () => {
    const { socket } = renderApp();
    await userEvent.click(screen.getByTestId('create-game-button'));
    expect(screen.getByRole('alert')).toHaveTextContent('Gib zuerst deinen Namen ein.');
    await userEvent.type(nameField(), 'Jörg');
    await userEvent.type(codeField(), 'AB');
    await userEvent.click(screen.getByTestId('join-game-button'));
    expect(screen.getByRole('alert')).toHaveTextContent('Der Lobby-Code hat 6 Zeichen.');
    expect(socket.sent).toEqual([]);
  });

  it('zeigt Meldungen des Servers und lässt es erneut versuchen', async () => {
    const socket = new FakeSocket();
    socket.replies['join-lobby'] = { success: false, error: 'In dieser Lobby heißt schon jemand Jörg.' };
    renderApp(socket);
    await userEvent.type(nameField(), 'Jörg');
    await userEvent.type(codeField(), 'ABC234{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('heißt schon jemand Jörg');
    expect(codeField()).toHaveValue('ABC234');
    expect(screen.getByTestId('join-game-button')).toBeEnabled();
  });

  it('meldet, wenn die Lobby nicht erstellt werden konnte', async () => {
    vi.spyOn(apiClient, 'post').mockRejectedValue(new Error('offline'));
    renderApp();
    await userEvent.type(nameField(), 'Jörg');
    await userEvent.click(screen.getByTestId('create-game-button'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Der Server antwortet gerade nicht');
  });

  it('übernimmt den Code aus einem Einladungslink', async () => {
    window.history.replaceState(null, '', '/?code=xyz789');
    rememberSeat(); // Eine alte Lobby darf die Einladung nicht verdrängen.
    const { socket } = renderApp();
    expect(screen.getByRole('heading', { name: 'Du bist eingeladen' })).toBeInTheDocument();
    expect(codeField()).toHaveValue('XYZ789');
    expect(socket.sent).toEqual([]);
  });

  it('merkt sich den Namen', () => {
    window.localStorage.setItem('triple.name', 'Anna-Lena');
    renderApp();
    expect(nameField()).toHaveValue('Anna-Lena');
  });

  it('wartet mit allen Knöpfen auf die Verbindung', async () => {
    const { goOffline } = renderApp();
    await goOffline();
    expect(screen.getByRole('status')).toHaveTextContent('Verbinde mit dem Server');
    expect(screen.getByTestId('create-game-button')).toBeDisabled();
    expect(screen.getByTestId('join-game-button')).toBeDisabled();
  });

  it('erklärt die Regeln und schließt sie mit Escape', async () => {
    renderApp();
    await userEvent.click(screen.getByTestId('game-rules-button'));
    expect(screen.getByRole('dialog', { name: 'Spielregeln' })).toHaveTextContent('Dänischer Geheimdienst');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
