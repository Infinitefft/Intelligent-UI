import type { UIBlock } from '../generative-ui/types/ui-block';
import type { FlatNode } from '../generative-ui/types/ui-node';

export type ChatPart =
  | { kind: 'text'; text: string }
  | { kind: 'ui'; id: string; block: UIBlock }

// type 保存 SSE 的 event 名称，方便聊天页按事件种类处理。
// done 继续由接流函数正常返回，error 继续通过抛错结束请求。
export type ChatStreamEvent =
  | { type: 'text.delta'; text: string }
  // Pick 只取块 ID 和初始状态；此时还没有节点组成的树。
  | { type: 'ui.start'; block: Pick<UIBlock, 'id' | 'initialState'> }
  | { type: 'ui.node'; blockId: string; node: FlatNode }
  | { type: 'ui.end'; blockId: string }
  | {
      type: 'warning';
      code: 'invalid_ui';
      message: string;
      // 块信息本身无效时，Go 发出的 warning 可能没有 blockId。
      blockId?: string;
    };

export async function readChatStream(
  message: string,
  onEvent: (part: ChatStreamEvent) => void,
): Promise<void> {
  const response = await fetch('/api/chat', {
    method: "POST",
    headers: { 'Content-Type': 'application/json'},
    body: JSON.stringify({ message }),
  })

  if (!response.ok) {
    throw new Error("聊天请求失败");
  }

  if (!response.body) {
    throw new Error("聊天接口没有返回响应流");
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = "";
  
  try {
    while (true) {
      const { value, done } = await reader.read();
      
      if (done) {
        break;
      }

      pending = (pending + value).replaceAll('\r\n', '\n');
      let boundary = pending.indexOf('\n\n');
      while (boundary !== -1) {
        const frame = pending.slice(0, boundary);
        pending = pending.slice(boundary + 2);
        boundary = pending.indexOf('\n\n');

        const line = frame.split('\n');

        const event = line.find((line) => line.startsWith('event:'))?.slice(6).trim();
        const dataLines = line.filter((line) => (
          line.startsWith('data:')
        )).map((line) => {
          const data = line.slice(5);
          return data.startsWith(' ') ? data.slice(1) : data;
        })

        // 回答结束后正常返回，避免落到下面的“提前结束”错误。
        if (event === 'done') return

        if (event === 'error') {
          const payload = JSON.parse(dataLines.join('\n')) as {
            message: string;
          };

          // 进入 ChatPage 的 catch，显示错误，finally 恢复发送按钮。
          throw new Error(payload.message);
        }

        if (event === 'text.delta') {
          const payload = JSON.parse(dataLines.join('\n')) as { text: string }
          onEvent({ type: 'text.delta', text: payload.text })
        }

        if (event === 'ui.start') {
          const payload = JSON.parse(dataLines.join('\n')) as {
            // 开始事件只有块信息，树由后续节点逐步组成。
            block: Pick<UIBlock, 'id' | 'initialState'>;
          };
          onEvent({ type: 'ui.start', block: payload.block });
        }

        if (event === 'ui.node') {
          const payload = JSON.parse(dataLines.join('\n')) as {
            // blockId 定位消息中的 UI 块；node.parentId 定位块内父节点。
            blockId: string;
            node: FlatNode;
          };
          onEvent({
            type: 'ui.node',
            blockId: payload.blockId,
            node: payload.node,
          });
        }

        if (event === 'ui.end') {
          const payload = JSON.parse(dataLines.join('\n')) as {
            blockId: string;
          };
          // 只通知这个块结束，继续读取后面的正文或其他 UI 块。
          onEvent({ type: 'ui.end', blockId: payload.blockId });
        }

        if (event === 'warning') {
          const payload = JSON.parse(dataLines.join('\n')) as {
            code: 'invalid_ui';
            message: string;
            blockId?: string;
          };
          // warning 不终止整条回复，交给聊天页处理提示。
          onEvent({ type: 'warning', ...payload });
        }
      }
    }

    throw new Error('聊天响应提前结束')
  } finally {
    reader.releaseLock();
  }
}
