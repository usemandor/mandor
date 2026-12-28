import {
    CHANNELS,
    conflictReadRequestSchema,
    conflictResolveRequestSchema,
    type ConflictDetail,
    type ConflictSummary,
} from '@mandor/ipc';
import { childNames } from '@mandor/git';
import type { Picks } from '@mandor/merge';
import { IdError } from '@mandor/schema';
import { listConflicts, removeConflict } from '@mandor/store-fs';
import { z } from 'zod';

import type { HandlerIpc } from '../ipc/handler-ipc.js';
import { rootedHandler } from '../ipc/rooted-handler.js';
import { announceConflictsChanged } from '../repo/conflict-events.js';
import { ORDER, shownClash } from '../repo/shown-parts.js';
import { askedOf, clashOfRecord } from './clash-of-record.js';
import { openedClash } from './opened-clash.js';
import { questionStamp } from './question-stamp.js';
import { resolveConflict } from './resolve-conflict.js';
import { summaryOfClash } from './summary-of-clash.js';

/**
 * Every clash that still has a question. A record whose questions were all answered since —
 * the file was edited by hand, or the other side took the same value — is taken away on the
 * way, and the window is told the list changed.
 */
async function listClashes(root: string): Promise<ConflictSummary[]> {
    const { conflicts } = await listConflicts(root);
    const summaries: ConflictSummary[] = [];
    let gone = false;

    for (const { id, record } of conflicts) {
        const clash = await clashOfRecord(root, record, askedOf);

        if (clash === null) {
            await removeConflict(root, id);
            gone = true;
        } else {
            summaries.push(await summaryOfClash(root, id, record, clash));
        }
    }

    if (gone) {
        announceConflictsChanged(root);
    }

    return summaries;
}

/** One clash opened. An id the repo keeps no record of is a request that is wrong. */
async function readClash(root: string, id: string, picks: Picks): Promise<ConflictDetail> {
    const { conflicts } = await listConflicts(root);
    const kept = conflicts.find((each) => each.id === id);
    const clash = kept === undefined ? null : await clashOfRecord(root, kept.record, openedClash);

    if (kept === undefined || clash === null) {
        if (kept !== undefined) {
            await removeConflict(root, id);
            announceConflictsChanged(root);
        }

        throw new IdError(id);
    }

    const { entity, name, reading } = clash;
    const { resultOf, units: asked, ...shown } = reading;
    const units = asked.map((unit) => ({ id: unit.id, stamp: questionStamp(unit.asks) }));
    const ordered = shown.parts.some((part) => part.name === ORDER);
    const names = ordered ? await childNames(root, 'HEAD', kept.record.path) : new Map();
    const said = shownClash({ parts: shown.parts, result: resultOf(picks) }, names);

    return { ...kept.record.by, ...shown, ...said, id, entity, name, units };
}

/**
 * The channels a renderer uses for the clashes of the open origin: the list, one clash opened,
 * and the way of closing one. The texts are worked out from the disk on each call, so the
 * window never reads a copy that went stale.
 */
export function registerConflictHandlers(ipc: HandlerIpc): () => void {
    const list = rootedHandler(z.object({}).strict(), (root) => listClashes(root));
    const read = rootedHandler(conflictReadRequestSchema, (root, { id, picks = {} }) =>
        readClash(root, id, picks),
    );
    const resolve = rootedHandler(
        conflictResolveRequestSchema,
        async (root, { id, picks, seen }) => {
            await resolveConflict(root, id, picks, seen);

            return {};
        },
    );

    ipc.handle(CHANNELS.conflictList, (_event, raw) => list(raw ?? {}));
    ipc.handle(CHANNELS.conflictRead, (_event, raw) => read(raw));
    ipc.handle(CHANNELS.conflictResolve, (_event, raw) => resolve(raw));

    return () => {
        ipc.removeHandler(CHANNELS.conflictList);
        ipc.removeHandler(CHANNELS.conflictRead);
        ipc.removeHandler(CHANNELS.conflictResolve);
    };
}
