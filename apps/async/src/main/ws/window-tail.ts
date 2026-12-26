import {
    ACTIVITY_WINDOW_BYTES,
    ACTIVITY_WINDOW_ENTRIES,
    operationEndOf,
    type ActivityRecord,
    type WsActivityPush,
} from '@mandor/ipc';

const BASE64_GROUP = 4;
const BASE64_BYTES = 3;
/** The most `=` a base64 text ends with. */
const BASE64_PADDING = 2;

/**
 * At most what the window weighs the frame at, without reading it: a text has no fewer UTF-8
 * bytes than code units, and base64 carries no fewer bytes than its groups minus the padding.
 * Weighing a frame lighter keeps more of the batch, never less than the window keeps.
 */
function lightestWeight(record: ActivityRecord): number {
    if (record.binary !== true) {
        return record.data.length;
    }

    return Math.max(0, (record.data.length / BASE64_GROUP) * BASE64_BYTES - BASE64_PADDING);
}

/**
 * The tail of a batch the window keeps, under its two caps and the same rule: the newest
 * frame always goes. A socket that floods large frames sent hundreds of megabytes a second to a
 * window that drops all but two on arrival, copied and parsed on the way and then thrown away.
 * A batch within the caps goes as it came.
 */
export function windowTail(
    records: ActivityRecord[],
    maxBytes: number = ACTIVITY_WINDOW_BYTES,
): ActivityRecord[] {
    let held = 0;
    let start = records.length;

    for (const record of records.toReversed()) {
        const weight = lightestWeight(record);
        const full = records.length - start >= ACTIVITY_WINDOW_ENTRIES;

        if (full || (start < records.length && held + weight > maxBytes)) {
            break;
        }

        held += weight;
        start -= 1;
    }

    return start === 0 ? records : records.slice(start);
}

/**
 * The batch as it crosses to the window: its tail, how many frames of its front stayed behind, so
 * the timeline counts them among the events it no longer keeps, and the operations that ended
 * among those, so the window still takes them off its live list. A batch within the caps crosses
 * whole and says nothing.
 */
export function windowBatch(
    records: ActivityRecord[],
    maxBytes: number = ACTIVITY_WINDOW_BYTES,
): Pick<WsActivityPush, 'dropped' | 'ended' | 'records'> {
    const tail = windowTail(records, maxBytes);
    const dropped = records.length - tail.length;

    if (dropped === 0) {
        return { records: tail };
    }

    const ended = records.slice(0, dropped).flatMap((record) => operationEndOf(record) ?? []);

    return ended.length === 0 ? { dropped, records: tail } : { dropped, ended, records: tail };
}
