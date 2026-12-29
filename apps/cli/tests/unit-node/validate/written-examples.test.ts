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
            settings: {
                ...SETTINGS,
                responses: [
                    {
                        name: 'Failed',
                        status: '500',
                        contentType: '',
                        schema: SCHEMA,
                        body: '"no"',
                    },
                ],
            },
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

describe('the values a workspace writes beside their schemas', () => {
    it('are the common responses and what each request or message sends as JSON', async () => {
        const broken = await brokenExamples(writtenExamples(DATA), new Map());

        expect(broken.map(({ item, at }) => [item, at])).toEqual([
            ['C', '/responses/Failed'],
            ['C/notify', '/payload'],
        ]);
        expect(broken[0]?.differences).toHaveLength(1);
    });
});
