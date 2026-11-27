export interface CardNode {
  id: string;
  type: 'card';
  label: string;
  children: UINode[];
}

export interface CheckboxNode {
  id: string;
  type: 'checkbox';
  label: string;
  bind: string;
}

export interface ProgressNode {
  id: string;
  type: 'progress';
  label: string;
  max: number;
  valueFrom: { fn: 'countChecked'; args: string[] };
}

export type UINode = CardNode | CheckboxNode | ProgressNode;

export interface UIBlock {
  id: string;
  initialState: Record<string, boolean>;
  tree: UINode;
}

export type ModelEvent =
  | { type: 'text.delta'; text: string }
  | { type: 'ui.block'; block: UIBlock }
  | { type: 'warning'; code: 'invalid_ui'; message: string }
  | { type: 'done' }
  | { type: 'error'; message: string };

export interface ModelConfig {
  baseURL: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
}
