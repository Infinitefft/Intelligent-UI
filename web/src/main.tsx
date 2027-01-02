import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ChatPage } from './pages/chat/ChatPage'


import { chatService } from './service/chat';

chatService.connect().catch(console.error);

// 临时暴露给浏览器控制台，方便手动调试
Object.assign(window, { chatService });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ChatPage />
  </StrictMode>,
)
