import {
  useState,
} from 'react';

import type { UIBlock } from './types';
import { UINodeRenderer } from './UINodeRenderer';

interface UIBlockViewProps {
  block: UIBlock;
}

export function UIBlockView({
  block,
}: UIBlockViewProps) {
  const [state, setState] = useState(block.initialState);

  function handleStateChange(key: string, checked: boolean) {
    setState((pre) => ({
      ...pre,
      [key]: checked,
    }));
  }

  return (
    <UINodeRenderer 
      node={block.tree}
      state={state}
      onStateChange={handleStateChange}
    />
  )
}