import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

import {
    createScriptVariables,
    scriptAreaPrefix,
    scriptPlaceKey,
    type ScriptVariables,
} from '@mandor/runner';
import { atomicWrite, inTurn, readTextOrNull } from '@mandor/store-fs';
import { safeStorage } from 'electron';
import { z } from 'zod';

import type { Logger } from '../log/create-logger.js';
import { hasSystemKeychain } from '../origin/system-keychain.js';
import { trackWrite } from '../runtime/write-drain.js';

/** Beside the app, never inside an origin; apart from the secrets the person wrote. */
const FILE = 'script-variables.json';

/** Writes that arrive together are one: a script may set a value for each message of a socket. */
const SETTLE_MS = 250;

/** The key of each place, and all its values in one ciphertext, in base64. */
const fileSchema = z.record(z.string(), z.string());

const entriesSchema = z.array(z.tuple([z.string(), z.string()]));

type Sealed = Record<string, string>;

/** What has to reach the file: the areas that were cleared, then the places that changed. */
type Changes = { cleared: string[]; changed: Set<string> };

export type KeptScriptVariables = ScriptVariables & {
    /** Resolves once what the last run kept is back, or could not be opened. */
    opened: Promise<void>;
};

/** A file that is missing or does not parse keeps nothing; one that cannot be read fails. */
async function readSealed(path: string): Promise<Sealed> {
    const text = (await readTextOrNull(path)) ?? '';

    try {
        const parsed = fileSchema.safeParse(JSON.parse(text));

        return parsed.success ? parsed.data : {};
    } catch {
        return {};
    }
}

/** The values of one place in clear; none when the keychain does not open them today. */
async function unsealed(text: string): Promise<[string, string][]> {
    try {
        const { result } = await safeStorage.decryptStringAsync(Buffer.from(text, 'base64'));

        return entriesSchema.parse(JSON.parse(result));
    } catch {
        return [];
    }
}

/** The places that hold something, each in one ciphertext; none without a keychain. */
async function sealedOf(places: readonly [string, [string, string][]][]): Promise<Sealed> {
    const sealed: Sealed = {};
    const full = places.filter(([, entries]) => entries.length > 0);

    if (full.length === 0 || !(await hasSystemKeychain())) {
        return sealed;
    }

    for (const [key, entries] of full) {
        const bytes = await safeStorage.encryptStringAsync(JSON.stringify(entries));

        sealed[key] = bytes.toString('base64');
    }

    return sealed;
}

/**
 * What scripts set, kept on this machine between one run of the app and the next: encrypted by
 * the keychain of the system, in a file of its own, and never in an origin. A system without a
 * keychain keeps them in memory, until the app closes.
 *
 * Nothing waits for the disk: a run reads and writes the memory, and the file follows. A place the
 * keychain cannot open today stays in the file as it is until something changes it.
 */
export function keptScriptVariables(
    userDataDir: string,
    logger: Pick<Logger, 'log'>,
): KeptScriptVariables {
    const path = join(userDataDir, FILE);
    const memory = createScriptVariables();
    let pending: Changes = { cleared: [], changed: new Set() };
    let opening = true;
    let waiting = false;

    async function open(): Promise<void> {
        try {
            for (const [key, text] of Object.entries(await readSealed(path))) {
                memory.restore(key, await unsealed(text));
            }
        } catch (error) {
            logger.log('warn', `what scripts set could not be read: ${String(error)}`);
        } finally {
            opening = false;
        }
    }

    const opened = open();

    async function write({ cleared, changed }: Changes): Promise<void> {
        const before = await readSealed(path);
        const kept = Object.entries(before).filter(
            ([key]) => !changed.has(key) && !cleared.some((prefix) => key.startsWith(prefix)),
        );
        const sealed = await sealedOf([...changed].map((key) => [key, memory.entries(key)]));
        const after = { ...Object.fromEntries(kept), ...sealed };

        if (Object.keys(before).length > 0 || Object.keys(after).length > 0) {
            await atomicWrite(path, JSON.stringify(after, null, 4));
        }
    }

    async function writeSoon(): Promise<void> {
        await opened;
        await sleep(SETTLE_MS);

        const changes = pending;

        // What changes from here on is not in this write: it asks for one of its own.
        pending = { cleared: [], changed: new Set() };
        waiting = false;

        try {
            await inTurn(path, () => write(changes));
        } catch (error) {
            // It goes with the next change instead of being lost with this one.
            pending = {
                cleared: [...changes.cleared, ...pending.cleared],
                changed: new Set([...changes.changed, ...pending.changed]),
            };
            logger.log('warn', `what scripts set could not be kept: ${String(error)}`);
        }
    }

    function save(): void {
        if (!waiting) {
            waiting = true;
            void trackWrite(writeSoon());
        }
    }

    function clearFrom(prefix: string): void {
        pending.cleared.push(prefix);
        save();
    }

    return {
        opened,
        values: (place) => memory.values(place),
        generation: (place) => memory.generation(place),
        apply(place, started, sets) {
            const before = memory.values(place);
            const verdict = memory.apply(place, started, sets);

            if (verdict === 'applied' && sets.some(({ name, value }) => before[name] !== value)) {
                pending.changed.add(scriptPlaceKey(place));
                save();
            }

            return verdict;
        },
        clear(area) {
            memory.clear(area);
            clearFrom(scriptAreaPrefix(area));
        },
        drop(place, names) {
            // Nothing changes: a place the keychain did not open today is not let go for this.
            if (names.length === 0) {
                return;
            }

            const key = scriptPlaceKey(place);

            memory.drop(place, names);
            pending.changed.add(key);
            save();

            // What is still on its way from the file brings those names back: they go again.
            if (opening) {
                void opened.then(() => {
                    memory.drop(place, names);
                });
            }
        },
        forget() {
            memory.forget();
            clearFrom('');
        },
    };
}
