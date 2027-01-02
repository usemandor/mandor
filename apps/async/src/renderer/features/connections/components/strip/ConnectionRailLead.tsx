import { useMessages } from '@mandor/i18n';
import type { ConnectionTransport } from '@mandor/schema';
import { isApplePlatform, shortcutLabel } from '@mandor/shell';
import { EditorRailRule, EditorRailSend } from '@mandor/ui';
import type { ComponentType } from 'react';

import { PublishOptions } from '../../../../editor/PublishOptions.js';
import { WaitForAck } from '../../../../editor/WaitForAck.js';
import type { ComposerPublish } from '../../../../events/composer-events-store.js';
import { GrpcRailLead } from './GrpcRailLead.js';

type LeadProps = { connectionId: string; onSend: () => void };

/** The transports whose send is not one button: each leads the rail its own way. */
const LEADS: Partial<Record<ConnectionTransport, ComponentType<LeadProps>>> = {
    grpc: GrpcRailLead,
};

type ConnectionRailLeadProps = {
    connectionId: string;
    /** Whether an emission of this event waits for the ack of the server. */
    expectAckEnabled: boolean;
    onExpectAckChange: (enabled: boolean) => void;
    onPublishChange: (publish: ComposerPublish) => void;
    onSend: () => void;
    publish: ComposerPublish | undefined;
    transport: ConnectionTransport;
};

/**
 * What every section of the event carries first in its rail: the send, how it is answered or
 * delivered where the transport has a say, and a line that parts them from the tools of the editor. The
 * message has no destination of its own, so the send is the first button and not a part of the
 * line of the address.
 */
export function ConnectionRailLead({
    connectionId,
    expectAckEnabled,
    onExpectAckChange,
    onPublishChange,
    onSend,
    publish,
    transport,
}: ConnectionRailLeadProps) {
    const messages = useMessages('connections');
    const Lead = LEADS[transport];

    if (Lead !== undefined) {
        return <Lead connectionId={connectionId} onSend={onSend} />;
    }

    return (
        <>
            <EditorRailSend
                label={messages('send')}
                onClick={onSend}
                shortcut={shortcutLabel('$mod+Enter', isApplePlatform())}
            />
            <WaitForAck
                enabled={expectAckEnabled}
                onChange={onExpectAckChange}
                transport={transport}
            />
            <PublishOptions onChange={onPublishChange} publish={publish} transport={transport} />
            <EditorRailRule />
        </>
    );
}
