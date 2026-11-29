import type { CardNode } from './nodes/card';
import type { CheckboxNode } from './nodes/checkbox';
import type { ProgressNode } from './nodes/progress';
import type { NumberNode } from './nodes/number';
import type { SliderNode } from './nodes/slider';
import type { InputNode } from './nodes/input';

export type UINode = 
  | CardNode 
  | CheckboxNode
  | ProgressNode
  | NumberNode
  | SliderNode
  | InputNode;
