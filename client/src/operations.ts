import type { Team } from '@/types';

export const MIN_PLAYERS = 5;

export const TEAM_NAME: Record<Team, string> = { agent: 'Agent', impostor: 'Hochstapler' };

export interface OperationText {
  label: string;
  description: string;
  /** Das übliche Ziel des Teams gilt für diese Person nicht. */
  replacesGoal?: boolean;
}

export const OPERATIONS: Record<string, OperationText> = {
  grudge: { label: 'Groll', description: 'Du gewinnst auch dann, wenn eine bestimmte Person aus dem anderen Team herausgewählt wird.' },
  infatuation: { label: 'Verliebtheit', description: 'Du gewinnst nur, wenn eine bestimmte andere Person gewinnt.', replacesGoal: true },
  scapegoat: { label: 'Sündenbock', description: 'Du gewinnst nur, wenn du selbst herausgewählt wirst.', replacesGoal: true },
  'sleeper agent': { label: 'Schläferagent', description: 'Hinweise zeigen dich im falschen Team. Gewertet wird dein wahres.' },
  'secret tip': { label: 'Geheimer Hinweis', description: 'Du erfährst das Team einer zufälligen Person.' },
  'secret intel': { label: 'Geheime Informationen', description: 'Du erfährst die Teams von zwei zufälligen Personen.' },
  'anonymous tip': { label: 'Anonymer Hinweis', description: 'Du erfährst das Team einer zufälligen Person.' },
  'old photographs': { label: 'Alte Fotografien', description: 'Du erfährst zwei Personen, die im selben Team sind.' },
  confession: { label: 'Beichte', description: 'Du wählst eine Person. Sie erfährt dein Team.' },
  'danish intelligence': { label: 'Dänischer Geheimdienst', description: 'Du wählst zwei Personen und erfährst ihre Teams.' },
  'unfortunate encounter': { label: 'Unglückliche Begegnung', description: 'Du wählst eine Person. Ihr erfahrt beide, ob unter euch ein Hochstapler ist.' },
  'spy transfer': { label: 'Agentenübertragung', description: 'Du wählst eine Person und wechselst heimlich in ihr Team.' },
};

/** Diese Operationen sehen die anderen nur als „geheim“. */
export const HIDDEN_OPERATIONS = ['grudge', 'infatuation', 'scapegoat', 'sleeper agent', 'secret tip'];

export const operationLabel = (name: string | null) =>
  !name || name === 'hidden' ? 'geheime Operation' : OPERATIONS[name]?.label ?? name;
