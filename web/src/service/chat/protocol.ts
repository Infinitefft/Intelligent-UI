import type { UIBlock } from '../../features/generative-ui/types/ui-block';
import type { FlatNode } from '../../features/generative-ui/types/ui-node';
import type { MessageID, ModelID, RequestID, RunID, ThreadID } from './types';

export type ClientMessage = Command;
export type ServerMessage = ACK | ServerEvent;

// 客户端命令
export type Command = ThreadStartCommand | SendMessageCommand | RunCancelCommand;

export interface SendMessageData {
  text: string;
}

export interface GenerationConfig {
  modelId: ModelID;
}

export interface SendMessagePayload {
  data: SendMessageData;
  // 省略配置时由服务端选择默认模型。
  config?: GenerationConfig;
}

export interface ThreadStartCommand {
  type: 'thread.start';
  requestId: RequestID;
  // 首次发送时由客户端生成会话 ID 和首条用户消息 ID。
  threadId: ThreadID;
  messageId: MessageID;
  payload: SendMessagePayload;
}

export interface SendMessageCommand {
  type: 'message.send';
  requestId: RequestID;
  threadId: ThreadID;
  messageId: MessageID;
  payload: SendMessagePayload;
}

export interface RunCancelCommand {
  type: 'run.cancel';
  requestId: RequestID;
  threadId: ThreadID;
  runId: RunID;
}

// 服务端受理结果
export type AckErrorCode =
  | 'UNAUTHORIZED'  // 用户未登录或登录状态已失效
  | 'QUOTA_EXCEEDED' // 用户可用额度已耗尽
  | 'MODEL_ACCESS_DENIED' // 无权使用指定模型，例如非 VIP 用户使用高级模型
  | 'RUN_IN_PROGRESS' // 当前会话已有生成任务正在执行
  | 'INVALID_PAYLOAD';  // 请求参数不合法，例如缺少必填字段或字段类型错误

export type AckPayloadType =
  | {
      ok: true;
    }
  | {
      ok: false;
      code: AckErrorCode;
    };

export interface ACK {
  type: "ack";
  requestId: RequestID;
  payload: AckPayloadType;
}

// 服务端事件
export type ServerEventType = ServerEvent['type'];

export type ServerEvent = {
  threadId: ThreadID;
  runId: RunID;
  messageId: MessageID;
} & (
  | { type: 'thread.start' }
  | { type: 'run.start' }
  | { type: 'text.delta'; payload: { text: string } }
  | { type: 'ui.start'; payload: { block: Pick<UIBlock, 'id' | 'initialState'> } }
  | { type: 'ui.node'; payload: { blockId: string; node: FlatNode } }
  | { type: 'ui.end'; payload: { blockId: string } }
  | {
      type: 'warning';
      payload: { code: 'invalid_ui'; message: string; blockId?: string };
    }
  | { type: 'run.cancelled' }
  | { type: 'run.completed' }
  | { type: 'run.failed'; payload: { message: string } }
);
