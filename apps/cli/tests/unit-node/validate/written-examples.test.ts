import type { WorkspaceData } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { brokenExamples, writtenExamples } from '../../../src/validate/written-examples.js';

const SETTINGS = { variables: [], headers: [] };

const SCHEMA = '{"type":"integer"}';

const DATA: WorkspaceData = {
    name: 'Shop',
    connections: [],
    environments: [],
    docs: [],
    globals: [],
    collections: [
        {
            name: 'C',
            settings: SETTINGS,
            folders: [],
            items: [
                {
                    kind: 'message',
                    name: 'notify',
                    tags: [],
                    body: { schema: SCHEMA, payload: '"one"' },
                },
                {
                    kind: 'request',
                    name: 'add',
                    tags: [],
                    body: { bodySchema: SCHEMA, body: { type: 'text', content: '"one"' } },
                },
            ],
        },
    ],
};

function sending(name: string, statuses: readonly string[]) {
    const examples = statuses.map((status) => ({ name: status, status, body: '{}' }));
    const body = { method: 'POST', bodySchema: SCHEMA, body: { type: 'json', content: '"one"' } };

    return { kind: 'request', name, tags: [], body: { ...body, examples } };
}

function shop(items: WorkspaceData['collections'][number]['items']): WorkspaceData {
    const collection = { name: 'C', settings: SETTINGS, folders: [], items };

    return { ...DATA, collections: [collection] };
}

describe('the values a workspace writes beside their schemas', () => {
    it('are what each request or message sends as JSON', async () => {
        const broken = await brokenExamples(writtenExamples(DATA), new Map());

        expect(broken.map(({ item, at }) => [item, at])).toEqual([['C/notify', '/payload']]);
        expect(broken[0]?.differences).toHaveLength(1);
    });

    it('name a request with its method before its name', () => {
        const written = writtenExamples(shop([sending('add', [])]));

        expect(written.map(({ item }) => item)).toEqual(['C/POST add']);
    });

    /** Sent on purpose to be refused, its body is not held to the schema. */
    it('leave out the body of a request whose every documented answer is a 4xx', () => {
        const items = [
            sending('refused', ['400', '4XX']),
            sending('both', ['201', '422']),
            sending('broken', ['500']),
            sending('undocumented', []),
        ];
        const bodies = writtenExamples(shop(items)).filter(({ at }) => at === '/body');

        expect(bodies.map(({ item }) => item)).toEqual([
            'C/POST both',
            'C/POST broken',
            'C/POST undocumented',
        ]);
    });

    it('tell nothing of an example whose type its schema cannot read', async () => {
        const example = {
            name: 'xml',
            status: '200',
            contentType: 'application/xml',
            body: '<a/>',
            schema: '{"type":"object"}',
        };
        const item = { kind: 'request', name: 'get', tags: [], body: { examples: [example] } };

        await expect(brokenExamples(writtenExamples(shop([item])), new Map())).resolves.toEqual([]);
    });
});
