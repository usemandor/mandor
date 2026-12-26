import type { MessageItem, SocketIoMessageItem } from '@mandor/schema';

import type { MessageKind } from '../../../composer/composed-kind.js';

/** A message of either kind as the window holds it: the kind says which address it has. */
export type HeldMessage = MessageItem & SocketIoMessageItem & { kind: MessageKind };
