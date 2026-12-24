import { isAbsolute, join } from 'node:path';

import { z } from 'zod';

import { atomicWrite } from '../disk/atomic-write.js';
import { readTextOrNull } from '../disk/read-text.js';

/** One place a landing changes, by its path from the root, and whether something was there. */
export type LandingPlace = { path: string; existed: boolean };

const JOURNAL_VERSION = 1;

const journalSchema = z.object({
    version: z.literal(JOURNAL_VERSION),
    places: z.array(z.object({ path: z.string().refine(staysInside), existed: z.boolean() })),
});

/** The file that says a landing is under way. It goes when the landing is done. */
export function journalFile(dir: string): string {
    return join(dir, 'landing.json');
}

export function writeJournal(dir: string, places: readonly LandingPlace[]): Promise<void> {
    return atomicWrite(journalFile(dir), JSON.stringify({ version: JOURNAL_VERSION, places }));
}

/**
 * The places of the landing under way in a stage, nothing when none began, or `unknown` for a
 * journal this version cannot read.
 */
export async function readJournal(dir: string): Promise<LandingPlace[] | 'unknown' | undefined> {
    const text = await readTextOrNull(journalFile(dir));

    if (text === null) {
        return undefined;
    }

    const read = journalSchema.safeParse(jsonOf(text));

    return read.success ? read.data.places : 'unknown';
}

function jsonOf(text: string): unknown {
    try {
        return JSON.parse(text);
    } catch {
        return undefined;
    }
}

function staysInside(path: string): boolean {
    return path !== '' && !isAbsolute(path) && !path.split(/[/\\]/u).includes('..');
}
