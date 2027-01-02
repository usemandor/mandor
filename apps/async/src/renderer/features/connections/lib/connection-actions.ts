import {
    eventOfMessage,
    type Connection,
    type ConnectionTransport,
    type MessagePayloadType,
} from '@mandor/schema';
import { fireAndForget } from '@mandor/shell';
import type { ToastRequest } from '@mandor/ui';
import type { TFunction } from 'i18next';

import type { FaultActions } from '../../../activity/fault-actions.js';
import type { ComposerEvent } from '../../../events/composer-events-store.js';
import { submitCall } from '../../../grpc-call/submit-call.js';
import { itemPathOfResource } from '../../../events/item-path-of-resource.js';
import { openSocket } from './open-socket.js';
import { sendComposerMessage } from './send-composer-message.js';
import { reconnectConnection } from './reconnect-connection.js';
import { requestConnectionToggle } from './toggle-connection.js';
import type { WorkspaceScope } from './workspace-scope.js';

type Addressee = { name: string; event: string | undefined };

/** A broker address is only what was written: the name of a message never stands for one. */
function written({ event }: Addressee): string {
    return event ?? '';
}

/** What the send is addressed to, where it is not the event of a named message. */
const ADDRESSES: Partial<Record<ConnectionTransport, (said: Addressee) => string>> = {
    mqtt: written,
    stomp: written,
};

/** The transports that send what they compose their own way, not as a frame of the socket. */
const OWN_SENDS: Partial<
    Record<ConnectionTransport, (connectionId: string, workspaceId: string) => void>
> = {
    grpc: submitCall,
};

type ConnectionActionsInput = {
    /** The event the composer holds, whose ack the send carries; free text asks for none. */
    composerEvent: ComposerEvent | undefined;
    /** The name the collection gives the event today, as the timeline signs the frame with it. */
    eventName: string;
    connection: Connection;
    connectionId: string;
    /** Whether the socket is live: a live connection toggles down, a dead one tries up. */
    live: boolean;
    notify: (request: ToastRequest) => void;
    payloadType: MessagePayloadType;
    scope: WorkspaceScope | null;
    translate: TFunction<'connections'>;
};

/**
 * The actions the panel offers over its connection: the switch that connects or disconnects it,
 * the reconnect to an address edited after the dial, the send of what the composer holds, and the
 * open past a broken script. The requests are built here and nowhere else, so what a send
 * carries — the event it goes to, the ack it waits for — is decided once.
 */
export function connectionActions(input: ConnectionActionsInput): {
    /** What the timeline offers over the connection it belongs to. */
    faultActions: FaultActions;
    onReconnect: () => void;
    onSend: (data: string) => void;
    onToggle: () => void;
} {
    /** The way out of a script that kept the socket shut: the same open, past the scripts. */
    function onConnectWithoutScripts(): void {
        if (input.scope === null) {
            return;
        }

        fireAndForget(openSocket(input.connection, input.scope, { skipScripts: true }));
    }

    function onReconnect(): void {
        if (input.scope === null) {
            return;
        }

        fireAndForget(reconnectConnection(input.connection, input.scope));
    }

    function onToggle(): void {
        requestConnectionToggle({
            connection: input.connection,
            live: input.live,
            notify: input.notify,
            scope: input.scope,
            translate: input.translate,
        });
    }

    function onSend(data: string): void {
        const own = OWN_SENDS[input.connection.transport];

        if (own === undefined) {
            sendAsFrame(input, data);

            return;
        }

        if (input.scope !== null) {
            own(input.connectionId, input.scope.workspaceId);
        }
    }

    return {
        faultActions: {
            connect: input.live ? undefined : onToggle,
            connectWithoutScripts: onConnectWithoutScripts,
        },
        onReconnect,
        onSend,
        onToggle,
    };
}

/** Sends the text of the composer as one frame, addressed the way its transport addresses it. */
function sendAsFrame(input: ConnectionActionsInput, data: string): void {
    const addressed = ADDRESSES[input.connection.transport] ?? eventOfMessage;

    sendComposerMessage({
        connection: input.connection,
        connectionId: input.connectionId,
        data,
        eventName: input.composerEvent === undefined ? '' : input.eventName,
        itemPath: itemPathOfResource(input.composerEvent?.eventResource ?? ''),
        event: addressed({ name: input.eventName, event: input.composerEvent?.event }),
        publish: input.composerEvent?.publish,
        expectAck: input.composerEvent?.expectAck,
        payloadType: input.payloadType,
        binaryEncoding: input.composerEvent?.binaryEncoding,
        schema: schemaToCheck(input),
        scope: input.scope,
    });
}

/** A schema judges a JSON payload alone, and a blank one judges nothing. */
function schemaToCheck({ composerEvent, payloadType }: ConnectionActionsInput): string | undefined {
    const schema = composerEvent?.schema ?? '';

    return payloadType === 'json' && schema.trim() !== '' ? schema : undefined;
}
