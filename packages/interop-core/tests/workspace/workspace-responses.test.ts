// The shared responses a delivery of the workspace takes: `workspace-responses`.
import { describe, expect, it } from 'vitest';

import type { WorkspaceData, WorkspaceResponse } from '../../src/workspace/workspace-data.js';
import {
    documentResponsesOf,
    withReachedResponses,
} from '../../src/workspace/workspace-responses.js';

const CONTENT = { status: '401', contentType: '', body: '' };

const RESPONSES: WorkspaceResponse[] = [
    { name: 'Denied', ...CONTENT, folder: ['Errors'], origin: { kind: 'openapi', sourceId: 's' } },
    { name: 'Unused', ...CONTENT },
];

function data(more: Partial<WorkspaceData> = {}): WorkspaceData {
    const body = { examples: [{ $ref: 'Denied' }] };
    const item = { kind: 'request', name: 'list', tags: [], body };
    const settings = { variables: [], headers: [], auth: undefined };
    const deep = { name: 'Deep', settings, folders: [], items: [item] };

    return {
        name: 'API',
        environments: [],
        globals: [],
        docs: [],
        connections: [],
        collections: [{ name: 'Orders', settings, folders: [deep], items: [] }],
        ...more,
    };
}

describe('the shared responses of a delivery', () => {
    it('are the ones its requests call, at any depth', () => {
        const reached = withReachedResponses(data({ responses: RESPONSES }));

        expect(reached.responses?.map(({ name }) => name)).toEqual(['Denied']);
    });

    it('leaves a workspace that has none as it was', () => {
        const none = data();

        expect(withReachedResponses(none)).toBe(none);
        expect(documentResponsesOf(none)).toEqual({});
    });

    it('are written without where they are filed or who brought them', () => {
        expect(documentResponsesOf(data({ responses: RESPONSES }))).toEqual({
            responses: [
                { name: 'Denied', ...CONTENT },
                { name: 'Unused', ...CONTENT },
            ],
        });
    });
});
