import type { UIBlock } from '../generative-ui/types/ui-block';

export type ChatPart =
  | { kind: 'text'; text: string }
  | { kind: 'ui'; id: string; block: UIBlock }

export async function readChatStream(
  message: string,
  onPart: (part: ChatPart) => void,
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
          onPart({ kind: 'text', text: payload.text })
        }

        if (event === 'ui.block') {
          const payload = JSON.parse(dataLines.join('\n')) as {
            block: UIBlock
          }
          onPart({ kind: 'ui', id: payload.block.id, block: payload.block })
        }
      }
    }

    throw new Error('聊天响应提前结束')
  } finally {
    reader.releaseLock();
  }
}
