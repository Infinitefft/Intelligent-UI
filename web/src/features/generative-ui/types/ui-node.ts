import type { CardNode } from './nodes/card';
import type { CheckboxNode } from './nodes/checkbox';
import type { ProgressNode } from './nodes/progress';
import type { NumberNode } from './nodes/number';
import type { SliderNode } from './nodes/slider';
import type { InputNode } from './nodes/input';
import type { SelectNode } from './nodes/select';
import type { ButtonNode } from './nodes/button';

export type UINode = 
  | CardNode 
  | CheckboxNode
  | ProgressNode
  | NumberNode
  | SliderNode
  | InputNode
  | SelectNode
  | ButtonNode;
