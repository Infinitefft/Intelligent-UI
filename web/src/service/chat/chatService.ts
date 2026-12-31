import type { transport } from '../im/transport.js';
import type { RequestID, RunID, ThreadID } from './types.ts';
import type { Command } from './protocol.ts'

interface ChatStatus {
  
}

interface PendingAckValue {
  resolve: (value: unknown) => void;
  reject: (reason?: unknown) => void;
}

// T: 传入transport中callbacks中的onMessage(data: T)
export class ChatService {
  public readonly transport: transport;
  private pendingAcks = new Map<RequestID, PendingAckValue>();

  constructor(transport: transport) {
    this.transport = transport;
  }

  async connect(): Promise<void> {
    await this.transport.connect();
  }

  send(command: Command, maxDelay: number) {
    const promise = new Promise((resolve, reject) => {
      this.transport.send(JSON.stringify(command));
      
      this.pendingAcks.set(command.requestId, {
        resolve,
        reject,
      });
    });

    promise.catch((error) => {
      console.log("拒绝了", error);
    })

    setTimeout(() => {
      this.pendingAcks.get(command.requestId)?.reject("超时了");
    }, maxDelay);
  }

  onMessage(): void {

  }

  disconnect(): void {

  }
}