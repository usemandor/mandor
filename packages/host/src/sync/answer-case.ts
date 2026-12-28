import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { blobText, indexAsDisk, sideChange } from '@mandor/git';
import { mergeFile } from '@mandor/merge';
import type { ConflictRecord } from '@mandor/schema';
import { atomicWrite, entityOfPath, removeRepoFile } from '@mandor/store-fs';

import type { Held, MergeCase } from './merge-cases.js';

/**
 * The workspaces and the globals are the person's work, and a clash there is asked about. What
 * else lives at the root is the repo's own file.
 */
function isWork(path: string): boolean {
    return path.startsWith('workspaces/') || entityOfPath(path)?.area === 'globals';
}

/** What one file of the merge becomes: its text, what it leaves behind and what stays to ask. */
export type Answer = {
    path: string;
    /** The places it was on either side that it is not in any more. */
    left: string[];
    /** `null` when nothing of the file is left. */
    text: string | null;
    /** A record when a person has to answer, `'own'` when this copy kept its own without asking. */
    ask: ConflictRecord | 'own' | null;
};

function textOf(root: string, held: Held | undefined): Promise<string | null> {
    return held === undefined ? Promise.resolve(null) : blobText(root, held.id);
}

/** Who made each side of a file that clashed, as far as the history tells. */
async function authorsOf(root: string, each: MergeCase): Promise<ConflictRecord['by']> {
    const ours = await sideChange(root, each.ours?.path ?? each.path, 'HEAD');
    const theirs = await sideChange(root, each.theirs?.path ?? each.path, 'MERGE_HEAD');

    return { ...(ours === null ? {} : { ours }), ...(theirs === null ? {} : { theirs }) };
}

/** Merges the three texts of a file. It only reads, so every answer is known before any write. */
export async function answerCase(root: string, each: MergeCase): Promise<Answer> {
    const { path } = each;
    const base = await textOf(root, each.base);
    const ours = await textOf(root, each.ours);
    const theirs = await textOf(root, each.theirs);
    const merged = mergeFile({ path, base, ours, theirs });
    const left = [each.base, each.ours, each.theirs].flatMap((held) =>
        held === undefined || held.path === path ? [] : [held.path],
    );
    const answer = { path, left: [...new Set(left)], text: merged.text };

    if (merged.conflicts.length === 0) {
        return { ...answer, ask: null };
    }

    if (!isWork(path)) {
        return { ...answer, ask: 'own' };
    }

    const at = new Date().toISOString();
    const by = await authorsOf(root, each);
    const record = { path, source: 'merge', base, theirs, at, by } as const;

    return { ...answer, ask: record };
}

async function writeText(root: string, path: string, text: string): Promise<void> {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await atomicWrite(join(root, path), text);
}

/**
 * Lays the answers over the open merge: what was left behind goes first, so no removal takes a
 * file another answer wrote, then each text. What was changed is staged even if a later write
 * fails, so a merge taken back takes it too. Answers every path it touched.
 */
export async function writeAnswers(root: string, answers: readonly Answer[]): Promise<string[]> {
    const left = answers.flatMap((answer) => answer.left);
    const gone = answers.filter((answer) => answer.text === null).map((answer) => answer.path);
    const kept = answers.flatMap(({ path, text }) => (text === null ? [] : [{ path, text }]));
    const touched: string[] = [];

    try {
        for (const path of [...left, ...gone]) {
            await removeRepoFile(root, path);
            touched.push(path);
        }

        for (const { path, text } of kept) {
            await writeText(root, path, text);
            touched.push(path);
        }
    } finally {
        await indexAsDisk(root, touched);
    }

    return touched;
}
