import type {
    InteropChannel,
    InteropDirection,
    InteropDocument,
    InteropOperation,
} from '@mandor/interop-core';

import { groupTagOf } from '../document/group-tag.js';
import { nameBeside, transportBeside } from '../document/transport-beside.js';
import { writtenAddress } from './channel-address.js';
import { messagesOfDocument, type WrittenMessages } from './document-messages.js';
import { channelServersOf, serversOfDocument } from './document-servers.js';
import { mqttOperationOf } from './mqtt-bindings.js';
import { pointerOf } from './pointer-of.js';
import { stompOperationOf } from './stomp-written.js';

/** The AsyncAPI action each direction of the IR is written as. */
const ACTIONS: Record<InteropDirection, string> = { incoming: 'send', outgoing: 'receive' };

/** What the traffic section shares while it is written. */
type Traffic = {
    document: InteropDocument;
    messages: WrittenMessages;
    /** The servers as the document writes them, for the channels that point at some. */
    servers: Record<string, Record<string, unknown>>;
};

/** The addresses and the traffic: channels, the operations that travel them, and their messages. */
export function trafficOfDocument(ir: InteropDocument): {
    channels: Record<string, unknown>;
    operations: Record<string, unknown>;
    components: Record<string, unknown>;
} {
    const traffic: Traffic = {
        document: ir,
        messages: messagesOfDocument(ir),
        servers: serversOfDocument(ir.servers),
    };
    const { components, schemas } = traffic.messages;

    return {
        channels: Object.fromEntries(
            ir.channels.map((channel) => [channel.name, channelOf(channel, traffic)]),
        ),
        operations: Object.fromEntries(
            ir.operations.map((operation) => [operation.name, operationOf(operation, traffic)]),
        ),
        components: {
            ...(components.size === 0 ? {} : { messages: Object.fromEntries(components) }),
            ...(Object.keys(schemas).length === 0 ? {} : { schemas }),
        },
    };
}

function channelOf(channel: InteropChannel, traffic: Traffic): Record<string, unknown> {
    const messages = traffic.messages.channels.get(channel.name);

    return {
        ...writtenAddress(channel.address),
        ...(channel.description === undefined ? {} : { description: channel.description }),
        ...channelServersOf(channel.servers, traffic.servers),
        ...(messages === undefined ? {} : { messages: Object.fromEntries(messages) }),
        ...channel.extras,
    };
}

function operationOf(operation: InteropOperation, traffic: Traffic): Record<string, unknown> {
    const message = traffic.messages.pointers.get(operation);

    return {
        action: ACTIONS[operation.direction],
        channel: { $ref: `#/channels/${pointerOf(operation.channel)}` },
        ...(message === undefined ? {} : { messages: [{ $ref: message }] }),
        ...tagsOf(operation),
        ...(operation.security.length === 0 ? {} : { security: securityOf(operation.security) }),
        ...transportBeside(operation, traffic.document),
        ...nameBeside(operation),
        ...mqttOperationOf(operation.mqtt),
        ...stompOperationOf(operation.stomp),
    };
}

/** The tag of the group goes first: it is the one that opens the folder again on the way back in. */
function tagsOf(operation: InteropOperation): Record<string, unknown> {
    const names = [
        ...(operation.group === undefined ? [] : [groupTagOf(operation.group)]),
        ...(operation.tags ?? []),
    ];

    return names.length === 0 ? {} : { tags: names.map((name) => ({ name })) };
}

/** In 3.x a security entry is the scheme itself, pointed at — not the named map 2.x used. */
function securityOf(names: readonly string[]): Record<string, unknown>[] {
    return names.map((name) => ({ $ref: `#/components/securitySchemes/${pointerOf(name)}` }));
}
