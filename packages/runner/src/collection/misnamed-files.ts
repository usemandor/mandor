import { type Err, failure } from '@mandor/ipc';
import { parseSendableItem, type SendableItem } from '@mandor/schema';
import { readItem } from '@mandor/store-fs';

import type { GivenFiles } from '../request/body-file-bytes.js';
import type { RunTarget } from './run-targets.js';

/** Where the requests of a run are read from. */
type ItemsAt = { root: string; workspaceId: string };

/** What the requests of a run have room for: the names of their file fields, and a binary body. */
type Room = { fields: ReadonlySet<string>; body: boolean };

function quoted(names: Iterable<string>): string {
    return Array.from(names, (name) => `"${name}"`).join(', ');
}

/** The names of the file fields a request sends: one that is off takes no file. */
function fileFieldsOf(item: SendableItem): string[] {
    if (!('body' in item) || !('fields' in item.body)) {
        return [];
    }

    return item.body.fields.flatMap((field) =>
        'kind' in field && field.kind === 'file' && field.enabled ? [field.key] : [],
    );
}

function roomOf(items: readonly SendableItem[]): Room {
    return {
        fields: new Set(items.flatMap(fileFieldsOf)),
        body: items.some((item) => 'body' in item && item.body.type === 'binary'),
    };
}

function strayFields(given: GivenFiles, { fields }: Room): string | null {
    const stray = [...given.fields.keys()].filter((name) => !fields.has(name));

    // A name that holds a variable is only known once the request resolves.
    if (stray.length === 0 || [...fields].some((name) => name.includes('{{'))) {
        return null;
    }

    const there =
        fields.size === 0 ? 'none has a file field' : `its file fields: ${quoted(fields)}`;

    return `No request of the run has a file field named ${quoted(stray)}; ${there}.`;
}

function strayBody(given: GivenFiles, { body }: Room): string | null {
    return given.body === undefined || body
        ? null
        : 'A file was handed for a binary body, and no request of the run has a binary body.';
}

/** The requests of the targets as they read, or `null` when one of them does not. */
async function itemsOf(
    { root, workspaceId }: ItemsAt,
    targets: readonly RunTarget[],
): Promise<SendableItem[] | null> {
    try {
        return await Promise.all(
            targets.map(async ({ id }) => parseSendableItem(await readItem(root, workspaceId, id))),
        );
    } catch {
        return null;
    }
}

async function strayOf(
    at: ItemsAt,
    targets: readonly RunTarget[],
    given: GivenFiles | undefined,
): Promise<string | null> {
    if (given === undefined || (given.fields.size === 0 && given.body === undefined)) {
        return null;
    }

    const items = await itemsOf(at, targets);

    if (items === null) {
        return null;
    }

    const room = roomOf(items);

    return strayFields(given, room) ?? strayBody(given, room);
}

/**
 * The refusal of a run handed a file that none of its requests takes, naming fields and never the
 * path; `null` while each one has its place. A request that does not read may be the one that
 * takes it, so then nothing is judged: the run tells that failure itself.
 */
export async function misnamedFiles(
    at: ItemsAt,
    targets: readonly RunTarget[],
    given: GivenFiles | undefined,
): Promise<Err | null> {
    const stray = await strayOf(at, targets, given);

    return stray === null ? null : failure('bad-request', stray);
}
