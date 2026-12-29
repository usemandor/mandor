// A shared example, one of its own, and a disk that keeps what a request writes of them.

import { exampleResource, itemResource } from '@mandor/collections';
import { success } from '@mandor/ipc';
import { REQUEST_ITEM_KIND, type RequestExample } from '@mandor/schema';
import { vi } from 'vitest';

export const ITEM = itemResource('Local', 'local', 'crear');
export const OTHER_ITEM = itemResource('Local', 'local', 'listar');
export const DENIED = exampleResource('Local', 'local', 'crear', 'Denied');
export const CREATED = exampleResource('Local', 'local', 'crear', 'Creado');

export const SHARED: RequestExample = {
    $ref: 'Denied',
    body: '{"code":"denied"}',
    contentType: 'application/json',
    name: 'Denied',
    status: '401',
};
export const MISSING: RequestExample = {
    $ref: 'Gone',
    body: '',
    contentType: '',
    name: 'Gone',
    status: '',
};
export const OWN: RequestExample = {
    body: '{}',
    contentType: 'application/json',
    name: 'Creado',
    status: '201',
};

type WriteArgument = { fields?: { examples?: RequestExample[] }; path: string };

/** Files that keep what was written to them, as the disk does. */
export function disk(byPath: Readonly<Record<string, RequestExample[]>>) {
    const held = new Map(Object.entries(byPath));

    vi.spyOn(window.mandor.collections, 'readItem').mockImplementation(({ path }) =>
        Promise.resolve(
            success({
                examples: held.get(path) ?? [],
                kind: REQUEST_ITEM_KIND,
                method: 'GET',
                name: path,
                url: '',
            }),
        ),
    );
    vi.spyOn(window.mandor.collections, 'writeItem').mockImplementation((request) => {
        const { fields, path } = request as WriteArgument;

        held.set(path, fields?.examples ?? []);

        return Promise.resolve(success({}));
    });

    return (path: string) => held.get(path) ?? [];
}

/** The calls that change a shared response, watched. */
export function responses() {
    const api = window.mandor.response;

    return {
        create: vi.spyOn(api, 'create'),
        delete: vi.spyOn(api, 'delete'),
        rename: vi.spyOn(api, 'rename'),
        write: vi.spyOn(api, 'write'),
    };
}
