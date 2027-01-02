import {
    ArrowInboundIcon,
    ArrowOutboundIcon,
    CheckAllIcon,
    CodeIcon,
    ConnectIcon,
    DisconnectIcon,
    ErrorIcon,
    TransportGrpcIcon,
    WarningIcon,
    type IconComponent,
} from '@mandor/icons';
import { ActivityMark, type ActivityTone } from '@mandor/ui';

import type { ActivityEntry } from '../../activity-entry.js';
import { entrySortOf, type EntrySort } from '../../lib/entry-sort.js';
import { ActivityHint } from './ActivityHint.js';

const MARK_OF_SORT: Record<EntrySort, { Glyph: IconComponent; tone: ActivityTone }> = {
    'broker-left': { Glyph: DisconnectIcon, tone: 'quiet' },
    broker: { Glyph: ConnectIcon, tone: 'quiet' },
    call: { Glyph: TransportGrpcIcon, tone: 'quiet' },
    'call-failed': { Glyph: ErrorIcon, tone: 'failed' },
    'broken-script': { Glyph: ErrorIcon, tone: 'failed' },
    connected: { Glyph: ConnectIcon, tone: 'opened' },
    disconnected: { Glyph: DisconnectIcon, tone: 'quiet' },
    ended: { Glyph: DisconnectIcon, tone: 'quiet' },
    fault: { Glyph: ErrorIcon, tone: 'failed' },
    'lost-reply': { Glyph: DisconnectIcon, tone: 'quiet' },
    received: { Glyph: ArrowInboundIcon, tone: 'inbound' },
    refused: { Glyph: ErrorIcon, tone: 'failed' },
    reply: { Glyph: CheckAllIcon, tone: 'outbound' },
    script: { Glyph: CodeIcon, tone: 'quiet' },
    sent: { Glyph: ArrowOutboundIcon, tone: 'outbound' },
    subscription: { Glyph: ArrowInboundIcon, tone: 'quiet' },
    unanswered: { Glyph: WarningIcon, tone: 'failed' },
    unsent: { Glyph: DisconnectIcon, tone: 'quiet' },
};

type EntryMarkProps = {
    entry: ActivityEntry;
    label: string;
};

/** The mark of an entry: the glyph and the colour of what it is, named in words. */
export function EntryMark({ entry, label }: EntryMarkProps) {
    const { Glyph, tone } = MARK_OF_SORT[entrySortOf(entry)];

    return (
        <ActivityHint className="flex shrink-0 items-center" content={label}>
            <ActivityMark label={label} tone={tone}>
                <Glyph size="2xs" />
            </ActivityMark>
        </ActivityHint>
    );
}
