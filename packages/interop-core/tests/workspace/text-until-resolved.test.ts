import type { CollectionItem } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import {
    isJsonOnlyOnceResolved,
    namesOfTextUntilResolved,
} from '../../src/workspace/text-until-resolved.js';
import type { WorkspaceData } from '../../src/workspace/workspace-data.js';

const UNQUOTED = '{"size": {{pageSize}}}';

function item(name: string, kind: string, body: Record<string, unknown>): CollectionItem {
    return { kind, name, tags: [], body };
}

function request(name: string, body: unknown, examples: unknown[] = []): CollectionItem {
    return item(name, 'request', { method: 'POST', url: '/x', body, examples });
}

describe('a JSON text that is JSON only with its variables written', () => {
    it.each([
        [UNQUOTED, true],
        ['[{{a}}, "{{b}}"]', true],
        ['{"size": "{{pageSize}}"}', false],
        ['{"size": 1}', false],
        ['not json', false],
        ['{ {{broken}}', false],
        ['', false],
    ])('%s: %s', (text, expected) => {
        expect(isJsonOnlyOnceResolved(text)).toBe(expected);
    });
});

describe('the items whose text leaves as text for that', () => {
    it('are named by their place: a body, an example, the variables of a query, a payload', () => {
        const data: WorkspaceData = {
            name: 'Shop',
            connections: [],
            environments: [],
            globals: [],
            docs: [],
            collections: [
                {
                    name: 'Orders',
                    settings: { variables: [], headers: [] },
                    folders: [
                        {
                            name: 'Public',
                            settings: { variables: [], headers: [] },
                            folders: [],
                            items: [request('List', { type: 'json', content: UNQUOTED })],
                        },
                    ],
                    items: [
                        request('Answered', { type: 'none' }, [
                            {
                                name: 'ok',
                                status: '200',
                                contentType: 'application/problem+json; charset=utf-8',
                                body: UNQUOTED,
                            },
                        ]),
                        request('Query', { type: 'graphql', query: '{a}', variables: UNQUOTED }),
                        request('Plain', { type: 'text', content: UNQUOTED }, [
                            {
                                name: 'ok',
                                status: '200',
                                contentType: 'text/plain',
                                body: UNQUOTED,
                            },
                        ]),
                        item('Join', 'message', { payloadType: 'json', payload: UNQUOTED }),
                        item('Say', 'message', { payloadType: 'text', payload: UNQUOTED }),
                        item('Broken', 'request', {}),
                    ],
                },
            ],
        };

        expect(namesOfTextUntilResolved(data)).toEqual([
            'Orders/Public/List',
            'Orders/Answered',
            'Orders/Query',
            'Orders/Join',
        ]);
    });
});
