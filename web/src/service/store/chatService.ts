import type { ServerEvent } from "../chat/protocol";
import type { transportState } from "../im/transport";

interface ChatServiceCallbacksProps {
  onEvent: (event: ServerEvent) => void;
  onStatusChange: (state: transportState) => void;
}

export const  ChatServiceCallbacks: ChatServiceCallbacksProps = {
  onEvent: (data: any) => {
    console.log(data);
  },
  onStatusChange: (state: any) => {
    console.log(state);
  }
}
