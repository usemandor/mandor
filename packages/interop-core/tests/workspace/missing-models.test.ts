import { describe, expect, it } from 'vitest';

import { missingModelsOf } from '../../src/workspace/missing-models.js';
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
                settings: {
                    ...SETTINGS,
                    responses: [
                        {
                            name: 'Failed',
                            status: '500',
                            contentType: '',
                            body: '',
                            schema: ref('Failure'),
                        },
                    ],
                },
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
    responsesOnRequests: true,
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
                callers: [{ path: ['Orders', 'old', 'create'] }, { path: ['Alfa'], model: true }],
            },
        ]);
    });

    it('counts a response of a level on each request that takes it', () => {
        const models = [
            { name: 'Alfa', schema: '{}' },
            { name: 'Zeta', schema: '{}' },
        ];

        expect(missingIn(workspace(models))).toEqual([
            {
                name: 'Failure',
                callers: [{ path: ['Orders', 'old', 'create'] }, { path: ['Orders', 'list'] }],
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
