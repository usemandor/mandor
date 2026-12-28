import { randomUUID } from 'node:crypto';
import { open, readFile } from 'node:fs/promises';
import { hostname } from 'node:os';

import { z } from 'zod';

import { isMissing } from './is-missing.js';

const CLAIM_OWNER = z.object({
    host: z.string(),
    pid: z.number().int().positive(),
    id: z.string(),
});

/** Who holds a claim, as its file says it. */
export type ClaimOwner = z.infer<typeof CLAIM_OWNER>;

/** This machine and system: a Linux inside Windows shares its name and not its processes. */
export function thisHost(): string {
    return `${hostname()}/${process.platform}`;
}

/** This process as the holder of one claim, told apart from every other it takes. */
export function newOwner(): ClaimOwner {
    return { host: thisHost(), pid: process.pid, id: randomUUID() };
}

/** Writes what a claim file says, over what it said; `wx` makes it, and only if it is not there. */
export async function writeOwner(file: string, text: string, flag: 'w' | 'wx'): Promise<void> {
    const claim = await open(file, flag);

    try {
        await claim.write(text);
    } finally {
        await claim.close();
    }
}

/**
 * The holder a claim file names; `gone` when there is no file, and null when it names nobody who
 * can be read: one being written, one let go of by a disk that kept it, or a refusal to read.
 */
export async function ownerOf(file: string): Promise<ClaimOwner | 'gone' | null> {
    try {
        return CLAIM_OWNER.parse(JSON.parse(await readFile(file, 'utf8')));
    } catch (error) {
        return isMissing(error) ? 'gone' : null;
    }
}
