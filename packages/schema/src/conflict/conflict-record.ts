import { z } from 'zod';

/** Folders of the repo that hold no work: git's own, and the private one of this machine. */
const NOT_WORK = new Set(['.git', '.mandor']);

/**
 * The folder a segment names on every system: Windows drops trailing dots and spaces and reads
 * names in any case, so `.GIT.` is `.git` there.
 */
function folderNamed(segment: string): string {
    return segment.replace(/[. ]+$/u, '').toLowerCase();
}

/** A segment of a work path: not empty, not `.` or `..`, and no folder that holds no work. */
function isWorkSegment(segment: string): boolean {
    return (
        segment !== '' && segment !== '.' && segment !== '..' && !NOT_WORK.has(folderNamed(segment))
    );
}

/**
 * A path that stays inside the work of the repo: relative, forward slashes, every segment a
 * work segment. Resolving a clash writes its path, so a record never names git's folder.
 */
function staysInRepo(path: string): boolean {
    return (
        path.length > 0 &&
        !path.includes('\\') &&
        !path.includes(':') &&
        path.split('/').every(isWorkSegment)
    );
}

const repoPathSchema = z.string().refine(staysInRepo, {
    error: 'A conflict path is relative to the repo and stays inside it',
});

/** Who last changed the file on one side, and when. A machine with no name leaves only when. */
const changeSchema = z
    .object({ author: z.string().optional(), at: z.iso.datetime({ offset: true }) })
    .strict();

/**
 * One clash waiting for a person. It keeps the two texts the file was merged from and nothing
 * else: «mine» is the file on disk, so a copy of it would only be able to go stale. The record
 * lives in `.mandor/conflicts/` and never reaches git. `source` says which step found the clash:
 * an old write from the window, or a merge of the origin. A merge adds what names the folders
 * the file sits in when one side deleted them.
 */
export const conflictRecordSchema = z
    .object({
        path: repoPathSchema,
        source: z.enum(['write', 'merge']),
        base: z.string().nullable(),
        theirs: z.string().nullable(),
        at: z.iso.datetime(),
        /**
         * The folder files above this one that one side of a merge deleted, with the text the
         * other side keeps: they go and come back with the answer.
         */
        folders: z.record(repoPathSchema, z.string()).optional(),
        /** Who made each side and when, when a merge could tell. */
        by: z
            .object({ ours: changeSchema.optional(), theirs: changeSchema.optional() })
            .strict()
            .optional(),
    })
    .strict();

export type ConflictRecord = z.infer<typeof conflictRecordSchema>;
