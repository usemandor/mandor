import { useMessages } from '@mandor/i18n';
import { Select } from '@mandor/ui';

import type { MessageKind } from '../../../../composer/composed-kind.js';
import { SheetHeader } from '../../../../sheet/components/page/SheetHeader.js';
import { SheetTitle } from '../../../../sheet/components/page/SheetTitle.js';
import { SHEET_KINDS } from '../../../../sheet/sheet-kinds.js';
import { TRANSPORT_LABELS } from '../../../connections/lib/transport-labels.js';
import type { HeldMessage } from '../../lib/held-message.js';
import { MESSAGE_KINDS } from '../../lib/message-kinds.js';

const TYPES = [
    'message',
    'socketio',
    'mqtt',
    'stomp',
    'grpc-message',
] as const satisfies readonly MessageKind[];

type MessageHeaderProps = {
    message: HeldMessage;
    onRetype: (kind: MessageKind) => void;
    resource: string;
    writing: boolean;
};

/** What the message is called, what it is and, while it is written, which type it is. */
export function MessageHeader({ message, onRetype, resource, writing }: MessageHeaderProps) {
    const sheet = useMessages('sheet');
    const rules = MESSAGE_KINDS[message.kind];
    const address = rules.said(message);

    return (
        <div className="flex shrink-0 items-start gap-gap-group" data-part="sheet-head">
            <div className="min-w-0 flex-1" data-part="sheet-head-names">
                <SheetHeader
                    detail={address === '' ? '' : sheet(rules.line, { address })}
                    kind={message.kind}
                >
                    <SheetTitle name={message.name} resource={resource} writing={writing} />
                </SheetHeader>
            </div>
            <TypeSelect kind={message.kind} onRetype={onRetype} writing={writing} />
        </div>
    );
}

type TypeSelectProps = Pick<MessageHeaderProps, 'onRetype' | 'writing'> & { kind: MessageKind };

function TypeSelect({ kind, onRetype, writing }: TypeSelectProps) {
    const sheet = useMessages('sheet');
    const connections = useMessages('connections');

    if (!writing) {
        return null;
    }

    return (
        <Select
            className="h-control shrink-0"
            label={sheet('messageKind')}
            onValueChange={onRetype}
            options={TYPES.map((type) => ({
                label: connections(TRANSPORT_LABELS[SHEET_KINDS[type].transport]),
                value: type,
            }))}
            value={kind}
        />
    );
}
