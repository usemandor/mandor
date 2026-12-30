import { describe, expect, it } from 'vitest';

import { missingModelsOf, missingResponsesOf } from '../../src/workspace/missing-models.js';
import type { WorkspaceData, WorkspaceModel } from '../../src/workspace/workspace-data.js';
import { workspaceOutline } from '../../src/workspace/workspace-outline.js';

const SETTINGS = { variables: [], headers: [] };

function ref(name: string): string {
    return JSON.stringify({ type: 'object', properties: { one: { $ref: name } } });
}

function request(name: string, bodySchema: string) {
    return { kind: 'request', name, tags: [], body: { method: 'POST', bodySchema } };
}

function workspace(models?: readonly WorkspaceModel[]): WorkspaceData {
    return {
        name: 'Pasarela',
        connections: [],
        environments: [],
        docs: [],
        globals: [],
        ...(models === undefined ? {} : { models }),
        collections: [
            {
                name: 'Orders',
                settings: SETTINGS,
                folders: [
                    {
                        name: 'old',
                        settings: SETTINGS,
                        folders: [],
                        items: [request('create', ref('Zeta'))],
                    },
                ],
                items: [
                    request('list', ref('Alfa')),
                    { kind: 'message', name: 'notify', tags: [], body: { schema: ref('Gone') } },
                ],
            },
        ],
    };
}

const UNKEPT = {
    collection: {},
    folder: {},
    namesModels: true,
};

function missingIn(data: WorkspaceData, unkept = UNKEPT) {
    const outline = workspaceOutline(data, { message: 'messagesNotHttp' }, unkept);

    return missingModelsOf(data, unkept, outline);
}

describe('the models a document would point at and not have', () => {
    it('names each with what calls it: requests, and models that are there', () => {
        const alfa = { name: 'Alfa', schema: ref('Zeta') };
        const failure = { name: 'Failure', schema: '{}' };

        expect(missingIn(workspace([alfa, failure]))).toEqual([
            {
                name: 'Zeta',
                callers: [
                    { path: ['Orders', 'old', 'create'], mark: 'POST' },
                    { path: ['Alfa'], model: true },
                ],
            },
        ]);
    });

    it('asks nothing of what does not leave, nor of a format that writes no models', () => {
        const names = missingIn(workspace()).map(({ name }) => name);

        expect(names).not.toContain('Gone');
        expect(names).toContain('Alfa');
        expect(missingIn(workspace(), { ...UNKEPT, namesModels: false })).toEqual([]);
    });
});

function calling(name: string, ...names: string[]) {
    const examples = names.map((each) => ({ $ref: each }));

    return { kind: 'request', name, tags: [], body: { method: 'POST', examples } };
}

describe('the shared responses a document would call and not have', () => {
    const data: WorkspaceData = {
        ...workspace(),
        responses: [
            { name: 'Failure', status: '500', contentType: '', body: '', schema: ref('Lost') },
        ],
        collections: [
            {
                name: 'Orders',
                settings: SETTINGS,
                folders: [],
                items: [calling('create', 'Failure', 'Gone'), calling('list', 'Gone')],
            },
        ],
    };

    it('names each with the requests that call it, and asks nothing of one that is there', () => {
        const outline = workspaceOutline(data, {}, UNKEPT);

        expect(missingResponsesOf(data, outline)).toEqual([
            {
                name: 'Gone',
                callers: [
                    { path: ['Orders', 'create'], mark: 'POST' },
                    { path: ['Orders', 'list'], mark: 'POST' },
                ],
            },
        ]);
    });

    it('takes no call to a shared response for a call to a model', () => {
        const names = missingIn(data).map(({ name }) => name);

        expect(names).not.toContain('Failure');
        expect(names).not.toContain('Gone');
    });

    it('tells a shared response apart among those that call a model', () => {
        expect(missingIn(data)).toEqual([
            { name: 'Lost', callers: [{ path: ['Failure'], response: true }] },
        ]);
    });
});
