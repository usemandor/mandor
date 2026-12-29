import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { CodegenSnippetRequest } from '@mandor/ipc';
import {
    createEnvironment,
    createRequestItem,
    REQUEST_ITEM_KIND,
    type RequestItem,
    type SnippetTarget,
} from '@mandor/schema';
import { createWorkspace, writeEnvironment, writeRepoTree } from '@mandor/store-fs';
import { afterEach, beforeEach } from 'vitest';

import { codeOfRequest } from '../../../src/codegen/code-of-request.js';

/** The value of the secret `token` unless a test sets another: too short to be searched for. */
export const PIN = 'pin42';

/** What this machine keeps and what a script set, both to be changed by a test. */
export type ShortSecrets = {
    root: string;
    kept: { token: string; port: string; last: string; globalKey?: string };
    script: Record<string, string>;
};

export type Fields = Partial<RequestItem>;

export function secret(name: string) {
    return { name, value: '', enabled: true, secret: true };
}

/** A repo with the workspace `shop` and the secrets `token`, `port` and `last`, all short. */
export function useShortSecrets(): ShortSecrets {
    const held: ShortSecrets = { root: '', kept: { token: PIN, port: '', last: '' }, script: {} };

    beforeEach(async () => {
        held.root = await mkdtemp(join(tmpdir(), 'mandor-short-secret-'));
        held.kept = { token: PIN, port: '3000', last: '1' };
        held.script = {};
        await writeRepoTree(held.root, 'Demo');
        await createWorkspace(held.root, { id: 'shop', name: 'Shop', kind: 'sync' });
        await writeEnvironment(
            held.root,
            'shop',
            createEnvironment({
                id: 'local',
                name: 'Local',
                variables: [secret('token'), secret('port'), secret('last')],
            }),
        );
    });

    afterEach(() => rm(held.root, { recursive: true, maxRetries: 10, force: true }));

    return held;
}

/** The store answers by the name the key ends in. */
export function placeOf(held: ShortSecrets, handed?: Record<string, string>) {
    return {
        root: held.root,
        repo: 'local',
        readSecret: (key: string) =>
            Promise.resolve(
                Object.entries(held.kept).find(([name]) => key.endsWith(name))?.[1] ?? null,
            ),
        handed,
    };
}

export function asked(fields: Fields, target: SnippetTarget = 'curl'): CodegenSnippetRequest {
    return {
        workspaceId: 'shop',
        environmentId: 'local',
        itemPath: 'orders/list',
        request: { ...createRequestItem({ name: 'x' }), ...fields, kind: REQUEST_ITEM_KIND },
        target,
    };
}

export function written(held: ShortSecrets, fields: Fields, handed?: Record<string, string>) {
    return codeOfRequest(placeOf(held, handed), asked(fields), { values: () => held.script });
}

export async function codeOf(
    held: ShortSecrets,
    fields: Fields,
    target?: SnippetTarget,
    handed?: Record<string, string>,
): Promise<string> {
    const result = await codeOfRequest(placeOf(held, handed), asked(fields, target), {
        values: () => held.script,
    });

    if (!result.ok) {
        throw new Error(result.error.message);
    }

    return result.value.code;
}

export function line(key: string, value: string) {
    return { key, value, enabled: true };
}
