import type { 
  RequestID, 
  timeStamp,
  ThreadID,
  RunID,
  MessageID,
} from "./types";

export type ServerMessage = ACK | ServerEvent;
export type ClientMessage = Command | ClientEvent;

export type ServerEventType = 
  | 'thread.start'
  | 'run.start'
  | 'text.delta'
  | 'ui.start'
  | 'ui.node'
  | 'ui.end'
  | 'warning'
  | 'run.cancelled'
  | 'run.completed'
  | 'run.failed'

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
  requestId: RequestID;
  payload: AckPayloadType;
}

export interface ServerEvent<TType extends ServerEventType, TPayload>  {
  threadId: ThreadID;
  runId: RunID;
  messageId: MessageID;
  type: TType;
  payload: TPayload;
}

interface ServerThreadStart extends ServerEvent<'thread.start', ServerThreadStartPayload> {

}

interface ServerThreadStartPayload {

}

export interface Command {
  requestId: RequestID;
  payload: CommandPayload;
}

interface CommandPayload {
  threadId: ThreadID;
  runId: RunID;
}

export interface ThreadStartCommand {
  type: "thread.start";
  payload: ThreadStartPayload;
}

interface ThreadStartPayload {
  threadId: ThreadID;
  message: string;
  createAt: timeStamp;
}

export interface RunStartCommnad {
  type: "run.start";
  payload: RunStartPayload;
}

interface RunStartPayload {

}

export interface RunCancalCommand {
  threadId: ThreadID;
  runId: RunID;
  type: "run.cancel",
  payload: RunCancelPayload;
}

interface RunCancelPayload {
  // createAt: timeStamp;
}

export interface SendMessageCommand {
  threadId: ThreadID;
  runId: RunID;
  type: "message.send";
  payload: SendMessagePayload;
}

interface SendMessagePayload {
  data: SendMessageData;
}
export interface SendMessageData {
  text: string;
}


export interface ClientEvent {
  requestId: RequestID;
  createAt: timeStamp;
}
