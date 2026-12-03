import { useState } from 'react';
import { UINodeRenderer } from './UINodeRenderer';
import { validateFields } from './utils/validateFields';
import type { UIBlock } from './types/ui-block';
import { buildPrompt } from './utils/buildPrompt';
import type { ButtonNode } from './types/nodes/button';

interface UIBlockViewProps {
  block: UIBlock;
  isStreaming: boolean;
  onSendMessage: (message: string) => void;
}

export function UIBlockView({
  block,
  isStreaming,
  onSendMessage,
}: UIBlockViewProps) {
  // 每个 UI 块有自己的一份状态，正文追加时不会重新初始化。
  const [state, setState] = useState(block.initialState);
  // 与业务状态一样，每个 UI 块独立保存一份操作记录。
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  // 根据当前规则和状态计算错误，字段展示与按钮提交共用这份结果。
  const errors: Record<string, string | undefined> =
    block.tree === null ? {} : validateFields(block.tree, state);
  // 只保存模板生成失败的信息，字段错误仍由 validateFields 计算。
  const [submitError, setSubmitError] = useState<string | null>(null);

  function handleStateChange(key: string, value: string | boolean | number) {
    setState((previous) => ({ ...previous, [key]: value }));

    // 字段修改后，开始展示它的校验结果。
    setTouched((previous) => ({ ...previous, [key]: true }));
  }

  function handleSubmit(button: ButtonNode) {
    // 与禁用按钮配合，生成期间不接受新提交。
    if (isStreaming) {
      return;
    }

    setSubmitError(null);

    // 点击提交后，未操作的关联字段也开始显示错误。
    setTouched((previous) => ({
      ...previous,
      ...Object.fromEntries(button.keys.map((key) => [key, true])),
    }));

    // 检查已有校验结果，不重新遍历树或执行字段规则。
    if (button.keys.some((key) => errors[key] !== undefined)) {
      return;
    }

    let message: string;

    try {
      message = buildPrompt(button, state);
    } catch (error: unknown) {
      // 模板生成失败时显示错误，保留所有输入，不发送请求。
      setSubmitError(
        error instanceof Error ? error.message : '生成提交消息失败',
      );
      return;
    }

    // 请求和请求错误由聊天页管理。
    // 此处只交出生成好的消息，不清空当前 UI 块的状态。
    onSendMessage(message);
  }

  // 返回 null 只是不输出 DOM，组件实例和上面建立的状态仍然保留。
  // 这个判断放在所有 Hooks 之后，保证每次渲染执行相同顺序的 Hooks。
  if (block.tree === null) {
    return null;
  }

  return (
    <>
      <UINodeRenderer
        node={block.tree}
        state={state}
        touched={touched}
        errors={errors}
        onStateChange={handleStateChange}
        isStreaming={isStreaming}
        onSubmit={handleSubmit}
      />
      {submitError !== null && <p role="alert">{submitError}</p>}
    </>
  );
}