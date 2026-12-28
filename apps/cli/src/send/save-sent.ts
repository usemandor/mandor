import { redactedText } from '@mandor/runner';
import type { CurlRequest } from '@mandor/schema';

import type { CliIo } from '../cli/cli-io.js';
import { UsageError } from '../cli/usage-error.js';
import { createOfKind } from '../mcp/item-writes.js';
import type { McpContext } from '../mcp/mcp-context.js';
import { assertGroup, findNode } from '../mcp/node-place.js';
import { REQUEST } from '../mcp/request-tools.js';
import { assertApp } from '../mcp/workspace-app.js';
import type { SendOptions } from './send-options.js';

/** Where `--save` keeps the request: a collection or folder that is there, and a name. */
export type SaveTarget = { context: McpContext; parent: string; name: string };

/** What became of `--save`: the id of the request kept, or why none was. */
export type Saved = { id: string; committed: boolean; commitError?: string } | { error: string };

const SHAPE = '--save takes "<workspace>/<collection>[/<folder>…]/<name>"';

function reasonOf(error: unknown): string {
    return redactedText(error instanceof Error ? error.message : String(error));
}

/** The folder `--save` names, found before anything is sent: written wrong, nothing goes out. */
async function folderId(context: McpContext, written: string): Promise<string> {
    try {
        const place = await findNode(context, written);

        assertApp(place.found, 'request');
        await assertGroup(place);

        return place.id;
    } catch (error) {
        throw new UsageError(`${SHAPE}. ${reasonOf(error)}`);
    }
}

export async function saveTarget(
    io: CliIo,
    { save, repos, origin }: SendOptions,
): Promise<SaveTarget | null> {
    if (save === null) {
        return null;
    }

    const cut = save.lastIndexOf('/');
    const name = save.slice(cut + 1).trim();

    if (cut <= 0 || name === '') {
        throw new UsageError(`${SHAPE}, not "${save}".`);
    }

    const allow = { execute: false, secretsEnv: false, scripts: false };
    // The request was sent by the time it is saved: a Ctrl+C then does not lose it.
    const ended = new AbortController().signal;
    const context = { io, repos, origin, app: null, allow, ended };

    return { context, parent: await folderId(context, save.slice(0, cut)), name };
}

/**
 * Keeps the request as the command wrote it, `{{name}}` and all, with the write and the commit of
 * `create_request`. The send was made already: a failure is answered, not thrown.
 */
export async function saveSent(target: SaveTarget, request: CurlRequest): Promise<Saved> {
    const { context, parent, name } = target;
    const { method, url, query, headers, body, settings, auth } = request;

    try {
        const { id, committed, commitError } = await createOfKind(context, REQUEST, {
            parent,
            name,
            keepFormat: true,
            method,
            url,
            query,
            headers,
            body,
            settings,
            ...(auth === undefined ? {} : { auth }),
        });

        return { id, committed, ...(commitError === undefined ? {} : { commitError }) };
    } catch (error) {
        return { error: reasonOf(error) };
    }
}
