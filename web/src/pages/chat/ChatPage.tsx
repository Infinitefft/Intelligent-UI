import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { readChatStream } from '../../features/chat/readChatStream';
import type { ChatPart } from '../../features/chat/readChatStream';
import { UIBlockView } from '../../features/generative-ui/UIBlockView';
import './chat-page.css';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  parts: ChatPart[];
}

export function ChatPage() {
  const [draft, setDraft] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 同步锁住本次请求，避免状态尚未重新渲染时重复提交。
  const sending = useRef(false);
  const canSend = !isStreaming && draft.trim() !== '';

  async function sendMessage(text: string) {
    if (sending.current || text.trim() === '') {
      return;
    }

    sending.current = true;
    setIsStreaming(true);
    setError(null);

    const userId = crypto.randomUUID();
    const assistantId = crypto.randomUUID();
    // 追加一轮消息，旧消息及其 UIBlockView 保持原有身份和状态。
    setMessages((previous) => [
      ...previous,
      { id: userId, role: 'user', parts: [{ kind: 'text', text }] },
      { id: assistantId, role: 'assistant', parts: [] },
    ]);

    function handlePart(part: ChatPart) {
      setMessages((previous) => previous.map((message) => {
        // 事件只追加到本次请求对应的助手消息。
        if (message.id !== assistantId) {
          return message;
        }

        const last = message.parts.at(-1);
        if (part.kind === 'text' && last?.kind === 'text') {
          return {
            ...message,
            parts: [
              ...message.parts.slice(0, -1),
              { kind: 'text', text: last.text + part.text },
            ],
          };
        }

        return { ...message, parts: [...message.parts, part] };
      }));
    }

    try {
      await readChatStream(text, handlePart);
    } catch (error: unknown) {
      // 失败时保留历史、原表单和已经收到的内容，不自动重试。
      setError(error instanceof Error ? error.message : '聊天请求失败');
    } finally {
      sending.current = false;
      setIsStreaming(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSend) {
      return;
    }

    const text = draft;
    setDraft('');
    void sendMessage(text);
  }

  return (
    <div className="chat-page">
      <header className="chat-header">
        <h1>Intelligent UI</h1>
      </header>

      <main className="chat-workspace">
        <section className="chat-replies" aria-label="聊天消息">
          {messages.length === 0 && (
            <p className="chat-empty">回复会显示在这里。</p>
          )}
          {messages.map((message) => (
            <article
              key={message.id}
              className={`chat-message chat-message-${message.role}`}
              aria-label={message.role === 'user' ? '你的消息' : '助手回复'}
            >
              <div className="chat-message-role">
                {message.role === 'user' ? '你' : '助手'}
              </div>
              {message.parts.map((part, index) => (
                part.kind === 'text' ? (
                  <p className="chat-message-text" key={`text-${index}`}>
                    {part.text}
                  </p>
                ) : (
                  <UIBlockView
                    key={`ui-${part.id}`}
                    block={part.block}
                    isStreaming={isStreaming}
                    onSendMessage={sendMessage}
                  />
                )
              ))}
            </article>
          ))}
          {error && <p className="chat-error" role="alert">{error}</p>}
        </section>

        <form className="chat-composer" onSubmit={handleSubmit}>
          <label htmlFor="chat-message">你的问题</label>
          <textarea
            id="chat-message"
            rows={2}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <div className="chat-actions">
            <button type="submit" disabled={!canSend}>
              {isStreaming ? '正在回复…' : '发送'}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
