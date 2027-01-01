import { codeOfRequest, waitingFilesOf } from '@mandor/runner';
import { parseSendableItem, snippetTargetsOf } from '@mandor/schema';
import { readItem } from '@mandor/store-fs';

import type { FoundWorkspace } from '../repos/repo-workspaces.js';
import { runEnvironment } from '../run/run-environment.js';
import { runValues } from '../run/run-values.js';

export type ItemCurlAsk = {
    found: FoundWorkspace;
    /** The request inside the collections of its workspace. */
    path: string;
    /** The environment, by name or id; null for the default of the workspace. */
    environment: string | null;
    /** `name=value`, as handed to this command. */
    vars: readonly string[];
};

/** A request written as curl, and what of it that text does not carry. */
export type ItemCurl = {
    curl: string;
    leftOutFile: string | null;
    leftOutAuth: string | null;
    /** The fields waiting for a file on this computer; null for the whole body. */
    waiting: (string | null)[];
};

/**
 * A saved request as curl, or as grpcurl when it is a gRPC one, resolved as the dialog of code of the app resolves
 * it. No secret is read, so one stays as `{{name}}`: nothing this prints is worth hiding.
 */
export async function itemCurl(ask: ItemCurlAsk): Promise<ItemCurl> {
    const { found, path, vars } = ask;
    const { root, id } = found.repo;
    const workspaceId = found.workspace.id;
    const resolved = await runEnvironment(found, ask.environment);
    const values = await runValues({ found, environment: resolved.environment, vars, env: {} });
    const item = parseSendableItem(await readItem(root, workspaceId, path));
    const result = await codeOfRequest(
        { root, repo: id, readSecret: values.readSecret, handed: values.handed },
        {
            workspaceId,
            environmentId: resolved.chosen,
            itemPath: path,
            request: item,
            // The first of its kind: curl, or grpcurl for a gRPC call.
            target: snippetTargetsOf(item.kind)[0],
        },
        { values: () => ({}) },
    );

    if (!result.ok) {
        throw new Error(result.error.message);
    }

    const { code, leftOutFile, leftOutAuth } = result.value;

    const waiting = await waitingFilesOf(root, { workspaceId, itemPath: path }, item);

    return { curl: code, leftOutFile, leftOutAuth, waiting };
}

function waitingNote(field: string | null): string {
    const holder = field === null ? 'The body' : `The field ${field}`;

    return `${holder} waits for a file: the command names none.`;
}

/** What the text of a curl leaves out, one sentence each. */
export function leftOutNotes({ leftOutFile, leftOutAuth, waiting }: ItemCurl): string[] {
    const file =
        leftOutFile === null ? [] : [`The body file ${leftOutFile} is not in the command.`];
    const auth =
        leftOutAuth === null
            ? []
            : [`The auth ${leftOutAuth} is worked out when sending: it is not in the command.`];

    return [...file, ...waiting.map(waitingNote), ...auth];
}
