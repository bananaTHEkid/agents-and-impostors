import type { Meta, StoryObj } from '@storybook/react-vite';
import GameRoom from '../components/GameRoom';
import { GamePhase } from '@/types';
import { screenProps } from './fixtures';

const meta: Meta<typeof GameRoom> = {
  title: 'Screens/GameRoom',
  component: GameRoom,
  parameters: { layout: 'fullscreen' },
};
export default meta;
type Story = StoryObj<typeof GameRoom>;

const tip = { name: 'secret tip', targetCount: 0, targets: [], message: 'Anna-Lena ist Hochstapler.', done: false };
const intel = { name: 'danish intelligence', targetCount: 2, targets: [], message: 'Wähle zwei Personen. Du erfährst, in welchem Team sie sind.', done: false };

export const OperationInfo: Story = { args: screenProps(GamePhase.OPERATION_ASSIGNMENT, { team: 'agent', operation: tip }) };
export const OperationChoice: Story = { args: screenProps(GamePhase.OPERATION_ASSIGNMENT, { team: 'impostor', operation: intel }) };
export const OperationDone: Story = { args: screenProps(GamePhase.OPERATION_ASSIGNMENT, { team: 'agent', operation: { ...tip, done: true } }) };
export const Voting: Story = { args: screenProps(GamePhase.VOTING, { team: 'agent', operation: { ...tip, done: true } }) };
export const Completed: Story = {
  args: screenProps(GamePhase.COMPLETED, { team: 'agent' }, {
    results: {
      winner: 'agent',
      eliminated: 'Anna-Lena',
      votes: { Jörg: 'Anna-Lena', Ben: 'Anna-Lena', 'Anna-Lena': 'Ben' },
      players: [
        { username: 'Jörg', team: 'agent', operation: 'secret tip', won: true },
        { username: 'Anna-Lena', team: 'impostor', operation: 'confession', won: false },
        { username: 'Ben', team: 'agent', operation: 'old photographs', won: true },
      ],
    },
  }),
};
