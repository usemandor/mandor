import { formatBytes, useLanguage, useMessages } from '@mandor/i18n';
import { use, type PropsWithChildren } from 'react';

import { formatActivityDate, formatActivityTime } from '../../lib/format-activity-time.js';
import { RowPointerContext } from '../../row-pointer.js';
import { ActivityHint } from './ActivityHint.js';

const COLUMN = 'w-14 shrink-0 text-end text-text-secondary';

/** Which line this is, which is what tells the kinds of line apart in the document. */
type LinePart =
    'activity-row' | 'activity-fault-row' | 'activity-status-row' | 'activity-script-row';

/** What a line says of itself to whoever reads the document rather than the screen. */
type LineMarks = {
    direction?: 'in' | 'out' | undefined;
    lost?: true | undefined;
    reply?: true | undefined;
};

type ActivityLineProps = PropsWithChildren<{
    at: number;
    /** Absent for what did not cross the wire: the column stays, empty. */
    bytes?: number | undefined;
    marks?: LineMarks | undefined;
    part: LinePart;
}>;

/**
 * One line of the activity, in four columns that never move: the mark, the detail on one line,
 * the weight and the moment. The mark and the detail are written inside it.
 */
export function ActivityLine({ at, bytes, children, marks, part }: ActivityLineProps) {
    const { entryId } = use(RowPointerContext);

    return (
        <div
            className="flex h-row min-w-0 flex-1 items-center gap-gap-control px-pad-panel text-xs tabular-nums"
            data-direction={marks?.direction}
            data-entry={entryId}
            data-lost={marks?.lost}
            // Every kind of line shares this box and keeps a name of its own, one of four literals.
            // eslint-disable-next-line mandor/require-component-identity
            data-part={part}
            data-reply={marks?.reply}
        >
            {children}
            <ActivityWeight bytes={bytes} />
            <ActivityTime at={at} />
        </div>
    );
}

function ActivityWeight({ bytes }: { bytes: number | undefined }) {
    const messages = useMessages('connections');
    const language = useLanguage();

    if (bytes === undefined) {
        return <span aria-hidden="true" className={COLUMN} />;
    }

    return (
        <ActivityHint className={COLUMN} content={messages('byteCount', { count: bytes })}>
            {formatBytes(bytes, language)}
        </ActivityHint>
    );
}

function ActivityTime({ at }: { at: number }) {
    const language = useLanguage();

    return (
        <ActivityHint className={COLUMN} content={formatActivityDate(at, language)}>
            <time dateTime={new Date(at).toISOString()}>{formatActivityTime(at, language)}</time>
        </ActivityHint>
    );
}
