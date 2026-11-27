import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ChatPage } from './features/chat/ChatPage'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ChatPage />
  </StrictMode>,
)
