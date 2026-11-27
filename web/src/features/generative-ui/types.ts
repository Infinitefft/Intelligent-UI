export interface UIBlock {
  id: string;
  initialState: Record<string, boolean>;
  tree: UINode;
}

export interface CardNode {
  type: 'card';
  label: string;
  children: UINode[];
}

export interface CheckboxNode {
  type: 'checkbox';
  label: string;
  bind: string;
}

export interface ProgressNode {
  type: 'progress';
  label: string;
  max: number;
  valueFrom: {
    fn: 'countChecked';
    args: string[];
  }
}

export type UINode = CardNode | CheckboxNode | ProgressNode;