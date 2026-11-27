import { useState } from 'react'
import type { FormEvent } from 'react'
import { readChatStream } from '../../features/chat/readChatStream'
import type { ChatPart } from '../../features/chat/readChatStream'
import { Card } from '../../features/generative-ui/components/Card/Card';
import './chat-page.css'

export function ChatPage() {
  const [draft, setDraft] = useState('')
  const [parts, setParts] = useState<ChatPart[]>([])
  const [isStreaming, setIsStreaming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const canSend = !isStreaming && draft.trim() !== ''

  function handlePart(part: ChatPart) {
    setParts((previous) => {
      const last = previous.at(-1)

      // 相邻文字合并成一段，卡片后面的文字另起一段。
      if (part.kind === 'text' && last?.kind === 'text') {
        return [
          ...previous.slice(0, -1),
          { kind: 'text', text: last.text + part.text },
        ]
      }

      return [...previous, part]
    })
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canSend) return

    const message = draft
    setDraft('')
    // 每次提交重新组装当前回复。
    setParts([])
    setError(null)
    setIsStreaming(true)

    try {
      await readChatStream(message, handlePart)
    } catch (error: unknown) {
      // 失败时保留已收到的内容，并显示错误。
      setError(error instanceof Error ? error.message : '聊天请求失败')
    } finally {
      setIsStreaming(false)
    }
  }

  return (
    <div className="chat-page">
      <header className="chat-header">
        <h1>Intelligent UI</h1>
      </header>

      <main className="chat-workspace">
        <section className="chat-replies" aria-label="回复">
          {parts.length === 0 && !isStreaming && !error && (
            <p className="chat-empty">回复会显示在这里。</p>
          )}
          <article aria-label="助手回复">
            {parts.map((part, index) =>
              part.kind === 'text' ? (
                <p key={`text-${index}`}>{part.text}</p>
              ) : (
                <Card key={`ui-${part.id}`} label="开发待办">
                  <p>待办项稍后接入。</p>
                </Card>
              ),
            )}
          </article>
          {error && <p role="alert">{error}</p>}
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
  )
}
