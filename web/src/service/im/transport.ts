export type WebSocketStatus =
  | "idle"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "failed"
  | "disconnected";

export interface transportState {
  status: WebSocketStatus;
  reconnectCount: number;
}

export interface transportCallbacks {
  onMessage: (data: string) => void;
  onStatusChange: (state: transportState) => void;
}

export class transport {
  private readonly url: string;
  private readonly maxReconnectCount: number;
  private readonly callback: transportCallbacks;

  public websocket: WebSocket | null = null;
  private version: number = 0;
  private connectPromise: Promise<void> | null = null;
  private manuallyClosed: boolean = false;
  private state: transportState = {
    status: "idle",
    reconnectCount: 0,
  };

  constructor(
    url: string,
    callback: transportCallbacks,
    maxReconnectCount: number = 5,
  ) {
    this.url = url;
    this.callback = callback;
    this.maxReconnectCount = maxReconnectCount;
  }

  connect(): Promise<void> {
    return this.beginConnect(false);
  }

  private beginConnect(isReconnect: boolean): Promise<void> {
    if (this.connectPromise !== null) {
      return this.connectPromise;
    }
    
    this.connectPromise = new Promise((resolve, reject) => {
      this.manuallyClosed = false;
      const v = ++this.version;
      const ws = new WebSocket(this.url);
      
      this.websocket = ws;

      ws.onopen = () => {
        console.log("连接成功");
        if (v !== this.version) {
          return; 
        }

        this.#updateState({
          status: "connected",
          reconnectCount: 0,
        });

        resolve();
      }
      
      ws.onmessage = (event: MessageEvent<unknown>) => {
        if (v !== this.version) return;
        if (typeof event.data !== "string") {
          console.warn("忽略非文本 WebSocket 消息");
          return;
        }

        this.callback.onMessage(event.data);
      };
      
      ws.onerror = (event: Event) => {
        console.log("连接出错", event);
        reject(event);
      }

      ws.onclose = (event: CloseEvent) => {
        reject(event.reason);
        if (v !== this.version) {
          return;
        }

        this.websocket = null;
        this.connectPromise = null;

        if (this.manuallyClosed) {
          return;
        }

        this.scheduleConnect(this.state.reconnectCount++);
      }
    })

    const promise = this.connectPromise;

    if (!isReconnect) {
      this.#updateState({
        status: "connecting",
      });
    }

    promise.catch(() => {
      if (promise !== this.connectPromise) {
        return;
      }

      this.connectPromise = null;

      if (this.websocket === null) {
        this.#updateState({
          status: "failed",
        });
      }
    })

    return promise;;
  }
  
  #sleep(count: number) {
    let jitter: number = (1 - 2 * Math.random()) * 0.5
    const delayTime = (2 ** count) * (1 + jitter) * 1000;
    console.log("重连等待时间", delayTime / 1000, "秒");
    return new Promise((resolve) => setTimeout(resolve, delayTime));
  }

  #updateState(patch: Partial<transportState>): void {
    this.state = {
      ...this.state,
      ...patch,
    };

    this.callback.onStatusChange(this.getState());
  }

  private async scheduleConnect(reconnectCount: number) {
    if (reconnectCount >= this.maxReconnectCount) {
      this.#updateState({
        status: "failed",
        reconnectCount: 0,
      })
      return;
    }
    
    this.#updateState({
      status: "reconnecting",
    })
    
    const v = this.version;
    await this.#sleep(reconnectCount);

    if (v !== this.version || this.manuallyClosed) {
      return;
    }

    try {
      await this.beginConnect(true);
    } catch (error) {
      console.log(error);
    }
  }

  disconnect(): void {
    this.manuallyClosed = true;
    this.connectPromise = null;

    this.#updateState({
      status: "disconnected",
      reconnectCount: 0,
    })

    if (this.websocket === null) {
      return;
    }
    
    this.websocket.close(1000);
    this.websocket = null;
  }

  send(data: string): void {
    if (this.websocket?.readyState !== WebSocket.OPEN) {
      throw new Error("WebSocket 未连接");
    }

    this.websocket.send(data);
  }

  getState(): Readonly<transportState> {
    return {
      ...this.state
    }
  }
}
