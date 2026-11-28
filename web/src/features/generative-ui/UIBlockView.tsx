import { useState } from 'react';
import { UINodeRenderer } from './UINodeRenderer';
import type { UIBlock } from './types/ui-block';

interface UIBlockViewProps {
  block: UIBlock;
}

export function UIBlockView({ block }: UIBlockViewProps) {
  // 每个 UI 块有自己的一份状态，正文追加时不会重新初始化。
  const [state, setState] = useState(block.initialState);

  function handleStateChange(key: string, value: boolean | number) {
    setState((previous) => ({ ...previous, [key]: value }));
  }

  return (
    <UINodeRenderer
      node={block.tree}
      state={state}
      onStateChange={handleStateChange}
    />
  );
}