import type { WorkspaceData } from '@mandor/interop-core';
import { inTurn, turnOver, turnsAsked, workspaceDataOf } from '@mandor/store-fs';

import { schemaBytesInForce } from '../limits/limits-in-force.js';

/** What one read of an export is of. */
export type ExportSource = {
    root: string;
    workspaceId: string;
    collection?: string | undefined;
};

/** The read an export is shown from and written from. */
export type ExportReads = {
    /** What there is now, for a person to choose from. */
    of: (source: ExportSource) => Promise<WorkspaceData>;
    /**
     * What a person was last shown of it, whatever was saved since: each mark names a place of
     * that read, and in another one the same place may be of something else.
     */
    shown: (source: ExportSource) => Promise<WorkspaceData>;
    release: () => void;
};

type ReadSource = (source: ExportSource) => Promise<WorkspaceData>;

/** A read, and how many turns its repo had been asked for when nothing crossed it. */
type Read = { asked: number; data: WorkspaceData };

type Kept = { source: ExportSource; read: Promise<Read> };

/**
 * Keeps the last read, so what is written is what was shown and it is read once. It is shown
 * again while nobody has asked for the turn of its repo since: a save in flight is waited for,
 * never left out.
 */
export function createExportReads(readSource: ReadSource = readFromDisk): ExportReads {
    let kept: Kept | undefined;

    /** The last read of the same, under way or done: asked for twice at once, it is read once. */
    function last(source: ExportSource): Promise<Read> | undefined {
        return kept !== undefined && isSame(kept.source, source) ? kept.read : undefined;
    }

    async function again(source: ExportSource): Promise<Read> {
        const next: Kept = { source, read: wholeRead(source, readSource) };

        kept = next;

        try {
            return await next.read;
        } catch (error) {
            if (kept === next) {
                kept = undefined;
            }

            throw error;
        }
    }

    return {
        of: async (source) => {
            const before = await (last(source) ?? again(source));
            const stands = before.asked === turnsAsked(source.root);

            return (stands ? before : await again(source)).data;
        },
        shown: async (source) => (await (last(source) ?? again(source))).data,
        release: () => {
            kept = undefined;
        },
    };
}

/**
 * One state of the source, never half of a save. It is read without the turn of its repo, so no
 * save waits for it; only when one crossed it is it read again, in turn.
 */
async function wholeRead(source: ExportSource, readSource: ReadSource): Promise<Read> {
    const asked = turnsAsked(source.root);

    await turnOver(source.root);

    const read = readSource(source);

    await Promise.allSettled([read]);

    if (asked === turnsAsked(source.root)) {
        return { asked, data: await read };
    }

    const inItsTurn = inTurn(source.root, () => readSource(source));

    return { asked: turnsAsked(source.root), data: await inItsTurn };
}

function isSame(one: ExportSource, other: ExportSource): boolean {
    return (
        one.root === other.root &&
        one.workspaceId === other.workspaceId &&
        one.collection === other.collection
    );
}

function readFromDisk({ root, workspaceId, collection }: ExportSource): Promise<WorkspaceData> {
    return workspaceDataOf(root, workspaceId, { schemaBytes: schemaBytesInForce(), collection });
}
