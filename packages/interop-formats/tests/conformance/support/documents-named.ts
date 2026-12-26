import type { InteropFile } from '@mandor/interop-core';

/** Documents of each format whose requests, or whose folders, take the names they are handed. */
type NamedDocument = (names: readonly string[]) => InteropFile[];

const POSTMAN = 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json';
const URL_OF_ALL = 'https://api.test';

function jsonFile(path: string, document: unknown): InteropFile[] {
    return [{ path, text: JSON.stringify(document) }];
}

function postmanOf(item: unknown[]): InteropFile[] {
    return jsonFile('tienda.json', { info: { name: 'Tienda', schema: POSTMAN }, item });
}

function postmanRequest(name: string): Record<string, unknown> {
    return { name, request: { method: 'GET', url: URL_OF_ALL } };
}

export function postmanRequests(names: readonly string[]): InteropFile[] {
    return postmanOf([{ name: 'Dentro', item: names.map(postmanRequest) }]);
}

export function postmanFolders(names: readonly string[]): InteropFile[] {
    return postmanOf(names.map((name) => ({ name, item: [postmanRequest('Lista')] })));
}

function insomniaOf(collection: unknown[]): InteropFile[] {
    const type = 'collection.insomnia.rest/5.0';

    return jsonFile('tienda.yaml', {
        type,
        schema_version: '5.1',
        name: 'Tienda',
        meta: { id: 'wrk_1' },
        collection,
    });
}

function insomniaRequest(name: string, index: number): Record<string, unknown> {
    return { name, url: URL_OF_ALL, method: 'GET', meta: { id: `req_${String(index)}` } };
}

export function insomniaRequests(names: readonly string[]): InteropFile[] {
    return insomniaOf(names.map(insomniaRequest));
}

export function insomniaFolders(names: readonly string[]): InteropFile[] {
    return insomniaOf(
        names.map((name, index) => ({
            name,
            meta: { id: `fld_${String(index)}` },
            children: [insomniaRequest('Lista', index)],
        })),
    );
}

function brunoOf(files: readonly InteropFile[]): InteropFile[] {
    return [
        ...jsonFile('tienda/bruno.json', { version: '1', name: 'Tienda', type: 'collection' }),
        ...files,
    ];
}

function brunoRequest(path: string, name: string): InteropFile {
    return {
        path: `tienda/${path}.bru`,
        text: `meta {\n  name: ${name}\n  type: http\n}\n\nget {\n  url: ${URL_OF_ALL}\n}\n`,
    };
}

export function brunoRequests(names: readonly string[]): InteropFile[] {
    return brunoOf(names.map((name, index) => brunoRequest(`r${String(index)}`, name)));
}

export function brunoFolders(names: readonly string[]): InteropFile[] {
    return brunoOf(
        names.flatMap((name, index) => [
            { path: `tienda/f${String(index)}/folder.bru`, text: `meta {\n  name: ${name}\n}\n` },
            brunoRequest(`f${String(index)}/lista`, 'Lista'),
        ]),
    );
}

function openapiOf(operations: readonly Record<string, unknown>[]): InteropFile[] {
    const responses = { default: { description: 'ok' } };
    const paths = Object.fromEntries(
        operations.map((operation, index) => [
            `/p${String(index)}`,
            { get: { ...operation, responses } },
        ]),
    );

    return jsonFile('tienda.json', {
        openapi: '3.1.0',
        info: { title: 'Tienda', version: '1' },
        paths,
    });
}

export function openapiRequests(names: readonly string[]): InteropFile[] {
    return openapiOf(names.map((summary) => ({ summary, tags: ['Dentro'] })));
}

export function openapiFolders(names: readonly string[]): InteropFile[] {
    return openapiOf(names.map((name) => ({ summary: 'Lista', tags: [name] })));
}

function asyncapiOf(
    names: readonly string[],
    operationOf: (name: string) => Record<string, unknown>,
    addressOf: (name: string) => string,
): InteropFile[] {
    const messages = { m: { payload: { type: 'string' } } };

    return jsonFile('pasarela.json', {
        asyncapi: '3.0.0',
        info: { title: 'Pasarela', version: '1' },
        channels: Object.fromEntries(
            names.map((name, index) => [
                `c${String(index)}`,
                { address: addressOf(name), messages },
            ]),
        ),
        operations: Object.fromEntries(
            names.map((name, index) => [
                `op${String(index)}`,
                {
                    action: 'receive',
                    channel: { $ref: `#/channels/c${String(index)}` },
                    ...operationOf(name),
                },
            ]),
        ),
    });
}

export function asyncapiMessages(names: readonly string[]): InteropFile[] {
    return asyncapiOf(
        names,
        () => ({}),
        (name) => name,
    );
}

export function asyncapiFolders(names: readonly string[]): InteropFile[] {
    return asyncapiOf(
        names,
        (name) => ({ tags: [{ name }] }),
        () => 'pedidos',
    );
}

function mandorOf(level: Record<string, unknown>): InteropFile[] {
    return jsonFile('tienda.mandor.yaml', {
        mandor: 'workspace',
        formatVersion: 1,
        app: 'sync',
        workspace: { name: 'Tienda' },
        collections: [{ name: 'Tienda', ...level }],
    });
}

function mandorRequest(name: string): Record<string, unknown> {
    return { kind: 'request', name, body: { method: 'GET', url: URL_OF_ALL } };
}

export function mandorRequests(names: readonly string[]): InteropFile[] {
    return mandorOf({ items: names.map(mandorRequest) });
}

export function mandorFolders(names: readonly string[]): InteropFile[] {
    return mandorOf({
        folders: names.map((name) => ({ name, items: [mandorRequest('Lista')] })),
    });
}

export type { NamedDocument };
