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

export interface SliderNode {
  id: string;
  type: 'slider';
  label: string;
  min: number;
  max: number;
  step: number;
  bind: string;
}

export interface NumberNode {
  id: string;
  type: 'number';
  label: string;
  valueFrom: MathExpression;
}

export interface ConstantExpression {
  type: 'constant';
  value: number;
}

export interface InputNode {
  id: string;
  type: 'input';
  label: string;
  bind: string;
  required?: boolean;
  minLength?: number;
  maxLength?: number;
}

export interface SelectOption {
  label: string;
  value: string;
}

export interface SelectNode {
  id: string;
  type: 'select';
  label: string;
  bind: string;
  required?: boolean;
  options: SelectOption[];
}

export interface ButtonNode {
  id: string;
  type: 'button';
  label: string;
  keys: string[];
  promptTemplate: string;
}

export interface VariableExpression {
  type: 'variable';
  key: string;
}

export interface ImageItem {
  url: string;
  label: string;
  alt: string;
}

export interface ImageNode extends ImageItem {
  id: string;
  type: 'image';
}

export interface ImageGalleryNode {
  id: string;
  type: 'imageGallery';
  label: string;
  images: ImageItem[];
}

export interface OperatorExpression {
  type: 'operator';
  operator: '+' | '-' | '*' | '/';
  left: MathExpression;
  right: MathExpression;
}

export type MathExpression = ConstantExpression | VariableExpression | OperatorExpression;
export type UIState = Record<string, boolean | number | string>;
export type UINode = CardNode | CheckboxNode | ProgressNode | SliderNode | NumberNode | InputNode | SelectNode | ButtonNode | ImageNode | ImageGalleryNode;

export interface UIBlock {
  id: string;
  initialState: UIState;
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

// Node → Go 的传输事件。text 是模型原文，可能包含半条 UI 记录。
export type AdapterEvent =
  | { type: 'model.delta'; text: string }
  | { type: 'done' }
  | { type: 'error'; message: string };
