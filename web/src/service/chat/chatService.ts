import type { Transport } from '../im/transport.js';
import type { RequestID, RunID, ThreadID } from './types.ts';
import type { Command } from './protocol.ts';
import type { transportState } from '../im/transport.js';
import { ChatServiceCallbacks as chatServiceCallbacks } from '../store/chatService.js';

import type { ServerEvent, ServerMessage, ACK } from './protocol.ts';

interface PendingAckValue {
  resolve: (value: ACK) => void;
  reject: (reason?: unknown) => void;
  timerId: ReturnType<typeof setTimeout>;
}


export class ChatService {
  public readonly transport: Transport;
  private pendingAcks = new Map<RequestID, PendingAckValue>();

  constructor(transport: Transport) {
    this.transport = transport;
  }

  async connect(): Promise<void> {
    await this.transport.connect();
  }

  send(command: Command, maxDelay: number): Promise<ACK> {
    const promise = new Promise<ACK>((resolve, reject) => {
      this.transport.send(JSON.stringify(command));

      const timerId = setTimeout(() => {
        reject(new Error("等待 ACK 超时"));
        this.pendingAcks.delete(command.requestId);
      }, maxDelay);
      
      this.pendingAcks.set(command.requestId, {
        resolve,
        reject,
        timerId,
      });
    });

    return promise;
  }

  onMessage(raw: string): void {
    const data: ServerMessage = JSON.parse(raw);
    if (data.type === "ack") {
      const pending = this.pendingAcks.get(data.requestId);
      if (!pending) {
        return;
      }
      clearTimeout(pending.timerId);
      this.pendingAcks.delete(data.requestId);
      pending.resolve(data);
      return;
    }
    
    this.#onEvent(data);
  }

  #onEvent(data: ServerEvent) {
    chatServiceCallbacks.onEvent(data);
  }

  onStatusChange(state: transportState) {
    if (
      state.status === 'disconnected' || 
      state.status === 'failed' || 
      state.status === 'reconnecting'
    ) {
      for (const [_, value] of this.pendingAcks) {
        value.reject(new Error("连接断开"));
        clearTimeout(value.timerId);
      }

      this.pendingAcks.clear();
    }

    chatServiceCallbacks.onStatusChange(state);  
  }

  disconnect(): void {
    this.transport.disconnect();
  }
}