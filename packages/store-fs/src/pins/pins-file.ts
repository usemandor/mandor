import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { parse, stringify } from 'yaml';

import { atomicWrite } from '../disk/atomic-write.js';
import { readTextOrNull } from '../disk/read-text.js';
import { mandorDir } from '../repo/repo-path.js';

/** What one person pinned in one workspace, inside `.mandor`: it never goes to git. */
export function pinsFile(root: string, workspaceId: string): string {
    return join(mandorDir(root), 'pins', `${workspaceId}.yaml`);
}

/**
 * Reads the pins as untrusted data; the IPC owner validates its contract. A file that is not
 * YAML is no pins at all. One that is there and cannot be read fails, or the next write would
 * drop what it holds.
 */
export async function readPins(root: string, workspaceId: string): Promise<unknown> {
    const source = await readTextOrNull(pinsFile(root, workspaceId));

    if (source === null) {
        return undefined;
    }

    try {
        return parse(source) as unknown;
    } catch {
        return undefined;
    }
}

/** Writes validated pins atomically under the private directory. */
export async function writePins(root: string, workspaceId: string, pins: unknown): Promise<void> {
    const path = pinsFile(root, workspaceId);

    await mkdir(dirname(path), { recursive: true });
    await atomicWrite(path, stringify(pins, { lineWidth: 0 }));
}
