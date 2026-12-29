import type { Meta, StoryObj } from '@storybook/react-vite';
import GameLobby from '../components/GameLobby';
import { GamePhase } from '@/types';
import { screenProps } from './fixtures';

const meta: Meta<typeof GameLobby> = {
  title: 'Screens/GameLobby',
  component: GameLobby,
  parameters: { layout: 'fullscreen' },
};
export default meta;
type Story = StoryObj<typeof GameLobby>;

export const HostView: Story = { args: screenProps(GamePhase.WAITING) };
export const GuestView: Story = { args: screenProps(GamePhase.WAITING, { username: 'Ben', isHost: false }) };
