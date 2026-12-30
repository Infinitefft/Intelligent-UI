interface transport {
  connect: () => Promise<void>,
  disconnect: () => void,
  send: (data: string) => void;
}


export class WebsocketTransport implements transport {
  private readonly url: string;
  private readonly maxReconnectCount: number;

  public websocket: WebSocket | null = null;
  private version: number = 0;
  private connectPromise: Promise<void> | null = null;
  private manuallyClosed: boolean = false;
  private reconnectCount: number = 0;

  constructor(url: string, maxReconnectCount: number = 5) {
    this.url = url;
    this.maxReconnectCount = maxReconnectCount;
  }

  connect(): Promise<void> {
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

        this.reconnectCount = 0;
        resolve();
      }
      
      ws.onmessage = (event) => {
        if (v !== this.version) return;

        console.log(event.data);
      };
      
      ws.onerror = (error) => {
        console.log("连接出错", error);
        reject(error);
      }
      ws.onclose = (event) => {
        reject(event);
        if (v !== this.version) {
          return;
        }

        this.websocket = null;
        this.connectPromise = null;

        if (this.manuallyClosed) {
          return;
        }
        this.scheduleConnect(this.reconnectCount++);
      }
    })

    return this.connectPromise;
  }
  
  #sleep(count: number) {
    let jitter: number = (1 - 2 * Math.random()) * 0.5
    const delayTime = (2 ** count) * (1 + jitter) * 1000;
    return new Promise((resolve) => setTimeout(resolve, delayTime));
  }

  private async scheduleConnect(reconnectCount: number) {
    if (reconnectCount >= this.maxReconnectCount) {
      
      return;
    }
    
    const v = this.version;
    await this.#sleep(reconnectCount);

    if (v !== this.version) {
      return;
    }

    try {
      await this.connect();
    } catch (error) {
    }
  }

  disconnect(): void {
    if (this.websocket === null) {
      return;
    }
    
    this.manuallyClosed = true;
    this.websocket.close();
    this.websocket = null;
    this.connectPromise = null;
  }

  send(data: string): void {
    if (this.websocket === null) {
      return;
    }

    if (this.websocket?.readyState !== WebSocket.OPEN) {
      throw new Error("WebSocket 未连接");
    }

    this.websocket.send(data);
  }
}