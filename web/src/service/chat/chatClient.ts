import type { WebSocketTransport } from '../im/transport.ts';

interface ChatStatus {
  
}

interface ChatClientProps {
  transport: WebSocketTransport;
  connect: () => Promise<void>;
  send: (data: string) => void;
  onMessage: () => void;
  disconnect: () => void;
  chatState: ChatStatus;
}

export class ChatClient {
  constructor() {

  }
}