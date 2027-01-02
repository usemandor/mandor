import type { ExportRecord } from '@mandor/ipc';

import {
    pickByKind,
    type ActivityEntry,
    type ByEntryKind,
    type ConnectionMessage,
} from '../../../activity/activity-entry.js';

/**
 * A frame as the recording writes it. What only says how the window draws it has no value, and a
 * line of JSON leaves out a key with none.
 */
function frameLine(detail: ConnectionMessage): ExportRecord {
    return { ...detail, environmentId: undefined, namedInRow: undefined };
}

const LINE_OF_KIND: ByEntryKind<ExportRecord> = {
    'connection-message': ({ detail }) => frameLine(detail),
    'connection-fault': ({ detail, kind }) => ({ kind, ...detail }),
    'connection-status': ({ at, detail, kind }) => ({ kind, at, ...detail }),
    'connection-script': ({ detail, kind }) => ({ kind, ...detail }),
};

/**
 * The timeline as the export channel takes it: one plain record per entry. A frame is the line
 * the recording writes of it, whole: its bytes, its topic, its headers, the status of a call. An
 * entry no frame made says its kind first, and nothing says a direction it never had.
 */
export function activityExportRecords(entries: readonly ActivityEntry[]): ExportRecord[] {
    return entries.map((entry) => pickByKind(LINE_OF_KIND, entry));
}
