import { BODY_WINDOW_BYTES, type ErrorCode } from '@mandor/ipc';
import type { ResponseBody } from '@mandor/schema';
import { fireAndForget } from '@mandor/shell';
import { useRemembered } from '@mandor/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { syncBridge } from '../../app/sync-bridge.js';
import { bytesOfEncoded, joinedBytes } from '../lib/body-bytes.js';

type StoredBody = Extract<ResponseBody, { kind: 'stored' }>;

/** What has been read of one body on disk, filed under the reference that names it. */
type Read = { bytes: Uint8Array; error: ErrorCode | null; ref: string };

export type BodyReading = {
    /** What has been read so far; all of it for a body that never left memory. */
    bytes: Uint8Array;
    error: ErrorCode | null;
    /** Reads the next window of a body on disk. With nothing left, or one already coming, it waits. */
    loadMore: () => void;
    /** What its tab had read before another one covered it is on its way back from the disk. */
    returning: boolean;
    /** The size of the whole body, which is more than `bytes` until the last window arrives. */
    total: number;
};

const NO_BYTES = new Uint8Array(0);
const NOTHING_READ: Read = { bytes: NO_BYTES, error: null, ref: '' };

/** How far into one body on disk somebody read. */
type Reach = { length: number; ref: string };

const NOWHERE: Reach = { length: 0, ref: '' };

type Outcome = { bytes: Uint8Array } | { error: ErrorCode };

/** One window. A refused answer or one the bridge cannot parse ends as a code, never as a throw. */
async function readWindow(ref: string, offset: number, length: number): Promise<Outcome> {
    try {
        const result = await syncBridge.request.readBody({ length, offset, ref });

        return result.ok ? { bytes: bytesOfEncoded(result.value) } : { error: result.error.code };
    } catch {
        return { error: 'unknown' };
    }
}

/** The read after a window arrived: it grows by the window, or keeps what it had and says why. */
function readAfter(previous: Read, stored: StoredBody, outcome: Outcome): Read {
    const { ref } = stored;
    const base = previous.ref === ref ? previous : { ...NOTHING_READ, ref };

    return 'bytes' in outcome
        ? { bytes: joinedBytes(base.bytes, outcome.bytes, stored.bytes), error: null, ref }
        : { ...base, error: outcome.error };
}

/**
 * The read grown up to `end`, a window at a time and handed back once: a body come back to shows
 * all it showed, not its first window. A window that fails, or brings nothing, ends it there.
 */
async function readUpTo(previous: Read, stored: StoredBody, end: number): Promise<Read> {
    const offset = previous.ref === stored.ref ? previous.bytes.length : 0;
    const length = Math.min(BODY_WINDOW_BYTES, end - offset);
    const next = readAfter(previous, stored, await readWindow(stored.ref, offset, length));
    const stuck = next.error !== null || next.bytes.length === offset;

    return stuck || next.bytes.length >= end ? next : readUpTo(next, stored, end);
}

/** The body that went to disk, read a window at a time; one held in memory is not. */
function storedOf(body: ResponseBody | null): StoredBody | null {
    if (body?.kind !== 'stored') {
        return null;
    }

    return body;
}

function inlineBytesOf(body: ResponseBody | null): Uint8Array {
    return body === null || body.kind === 'stored' ? NO_BYTES : bytesOfEncoded(body);
}

/**
 * The bytes of a response body. One that stayed in memory is there whole. One that went to disk
 * is read a window at a time, and never the file at once: the first window comes with the body,
 * the next ones when the viewer asks for them. A body whose reference changes starts over.
 */
export function useBodyWindow(body: ResponseBody | null): BodyReading {
    const stored = storedOf(body);
    const inline = useMemo(() => inlineBytesOf(body), [body]);
    const [read, setRead] = useState<Read>(NOTHING_READ);
    // The tab keeps how far it was read and never the bytes, which the disk already has.
    const [reach, setReach] = useRemembered<Reach>('body-reach', NOWHERE);
    /** The settled cursor advances before React commits, so callbacks cannot reread a window. */
    const settled = useRef<Read>(NOTHING_READ);
    /** Identity distinguishes successive reads, including a reference left and opened again. */
    const reading = useRef<{ ref: string } | null>(null);
    const own = read.ref === stored?.ref ? read : NOTHING_READ;
    const before = reach.ref === stored?.ref ? reach.length : 0;

    const loadMore = useCallback(() => {
        if (stored === null || reading.current?.ref === stored.ref) {
            return;
        }

        const offset = settled.current.ref === stored.ref ? settled.current.bytes.length : 0;

        if (offset >= stored.bytes) {
            return;
        }

        const pending = { ref: stored.ref };
        const end = Math.min(stored.bytes, Math.max(before, offset + BODY_WINDOW_BYTES));

        reading.current = pending;
        fireAndForget(
            readUpTo(settled.current, stored, end).then((next) => {
                if (reading.current !== pending) {
                    return;
                }

                settled.current = next;
                reading.current = null;
                setRead(next);
                setReach({ length: next.bytes.length, ref: stored.ref });
            }),
        );
    }, [before, setReach, stored]);

    useEffect(() => {
        return () => {
            reading.current = null;
        };
    }, [stored?.ref]);

    useEffect(() => {
        // Only a body nothing answered for yet: a window that came back empty is an answer.
        if (own === NOTHING_READ) {
            loadMore();
        }
    }, [loadMore, own]);

    return {
        bytes: stored === null ? inline : own.bytes,
        error: own.error,
        loadMore,
        returning: own === NOTHING_READ && before > 0,
        total: stored === null ? inline.length : stored.bytes,
    };
}
