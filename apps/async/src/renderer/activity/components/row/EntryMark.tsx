import {
    ArrowInboundIcon,
    ArrowOutboundIcon,
    CheckAllIcon,
    CodeIcon,
    ConnectIcon,
    DisconnectIcon,
    ErrorIcon,
    WarningIcon,
    type IconComponent,
} from '@mandor/icons';

import type { ActivityEntry } from '../../activity-entry.js';
import { entrySortOf, type EntrySort } from '../../lib/entry-sort.js';
import { ActivityHint } from './ActivityHint.js';
import { ActivityMark, type ActivityTone } from './ActivityMark.js';

const MARK_OF_SORT: Record<EntrySort, { Glyph: IconComponent; tone: ActivityTone }> = {
    'broken-script': { Glyph: ErrorIcon, tone: 'failed' },
    connected: { Glyph: ConnectIcon, tone: 'opened' },
    disconnected: { Glyph: DisconnectIcon, tone: 'quiet' },
    ended: { Glyph: DisconnectIcon, tone: 'quiet' },
    fault: { Glyph: ErrorIcon, tone: 'failed' },
    received: { Glyph: ArrowInboundIcon, tone: 'inbound' },
    reply: { Glyph: CheckAllIcon, tone: 'outbound' },
    script: { Glyph: CodeIcon, tone: 'quiet' },
    sent: { Glyph: ArrowOutboundIcon, tone: 'outbound' },
    unanswered: { Glyph: WarningIcon, tone: 'failed' },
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
