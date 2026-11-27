import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import './chat-page.css'

type ChatPageProps = {
  children?: ReactNode
  onSend?: (message: string) => void
  isStreaming?: boolean
}

export function ChatPage({ children, onSend, isStreaming = false }: ChatPageProps) {
  const [draft, setDraft] = useState('')
  const canSend = Boolean(onSend) && !isStreaming && draft.trim() !== ''

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canSend || !onSend) return

    onSend(draft)
    setDraft('')
  }

  return (
    <div className="chat-page">
      <header className="chat-header">
        <h1>Intelligent UI</h1>
      </header>

      <main className="chat-workspace">
        <section className="chat-replies" aria-label="回复">
          {children ?? <p className="chat-empty">回复会显示在这里。</p>}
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
            {!onSend && <span>发送功能等待接入</span>}
            <button type="submit" disabled={!canSend}>
              {isStreaming ? '正在回复…' : '发送'}
            </button>
          </div>
        </form>
      </main>
    </div>
  )
}
