import {
    GRPC_REQUEST_ITEM_KIND,
    REQUEST_ITEM_KIND,
    type CommandParse,
    type SendableItem,
    type SendableKind,
} from '@mandor/schema';

import { applyCurl } from './apply-curl.js';
import { applyGrpcurl } from './apply-grpcurl.js';

/** A pasted command main could read: a curl or a grpcurl. */
export type ReadCommand = Exclude<CommandParse, { kind: 'invalid' }>;

/** The kind of request a command describes, and what it makes of one. */
export type CommandFill = {
    kind: SendableKind;
    apply: (current: SendableItem) => SendableItem;
};

type CommandKind = ReadCommand['kind'];

type ReadOf<K extends CommandKind> = ReadCommand & { kind: K };

const FILL_OF: { [K in CommandKind]: (read: ReadOf<K>) => CommandFill } = {
    parsed: ({ request }) => ({
        kind: REQUEST_ITEM_KIND,
        apply: (current) => applyCurl(current, request),
    }),
    grpc: ({ request }) => ({
        kind: GRPC_REQUEST_ITEM_KIND,
        apply: (current) => applyGrpcurl(current, request),
    }),
};

function fillOfKind<K extends CommandKind>(read: ReadOf<K>): CommandFill {
    return FILL_OF[read.kind](read);
}

export function commandFillOf(read: ReadCommand): CommandFill {
    return fillOfKind(read);
}
