import type { Meta, StoryObj } from '@storybook/react-vite';
import LandingPage from '../components/LandingPage';

const meta: Meta<typeof LandingPage> = {
  title: 'Screens/LandingPage',
  component: LandingPage,
  parameters: { layout: 'fullscreen' },
  args: { isConnected: true, error: '', onCreate: async () => undefined, onJoin: async () => undefined },
};
export default meta;
type Story = StoryObj<typeof LandingPage>;

export const Default: Story = {};
export const Connecting: Story = { args: { isConnected: false } };
export const WithError: Story = { args: { error: 'Diese Lobby gibt es nicht. Prüfe den Code.' } };
