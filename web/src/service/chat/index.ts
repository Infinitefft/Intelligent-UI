import { Transport } from "../im/transport";
import { ChatService } from "./chatService";

import type { transportState } from "../im/transport";
import type { ServerMessage } from "./protocol";

const transport = new Transport(`ws://${window.location.host}/api/ws`, {
  onMessage: (message: string) => {
    chatService.onMessage(message);
  },
  onStatusChange: (state: transportState) => {
    chatService.onStatusChange(state);
  }
})


export const chatService = new ChatService(transport);