import { useState } from 'react';
import { UINodeRenderer } from './UINodeRenderer';
import type { UIBlock } from './types/ui-block';

interface UIBlockViewProps {
  block: UIBlock;
}

export function UIBlockView({ block }: UIBlockViewProps) {
  // 每个 UI 块有自己的一份状态，正文追加时不会重新初始化。
  const [state, setState] = useState(block.initialState);
  // 与业务状态一样，每个 UI 块独立保存一份操作记录。
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  function handleStateChange(key: string, value: string | boolean | number) {
    setState((previous) => ({ ...previous, [key]: value }));
    // 用户修改过这个字段后，开始展示它的校验错误。
    setTouched((previous) => ({ ...previous, [key]: true }));
  }

  return (
    <UINodeRenderer
      node={block.tree}
      state={state}
      touched={touched}
      onStateChange={handleStateChange}
    />
  );
}