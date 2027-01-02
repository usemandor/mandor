import type {
    GrpcMessageItem,
    MessageItem,
    MqttMessageItem,
    SocketIoMessageItem,
    StompMessageItem,
} from '@mandor/schema';

import type { MessageKind } from '../../../composer/composed-kind.js';

/** A message of any kind as the window holds it: the kind says which address it has. */
export type HeldMessage = MessageItem &
    SocketIoMessageItem &
    MqttMessageItem &
    StompMessageItem &
    GrpcMessageItem & { kind: MessageKind };
