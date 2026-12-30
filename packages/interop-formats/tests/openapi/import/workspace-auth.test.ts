import { degradation, type InteropDocument, type InteropOperation } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import {
    workspaceAuthNotesOf,
    workspaceAuthOf,
    workspaceResourceOf,
} from '../../../src/openapi/import/workspace-auth.js';
import { documentOf } from '../support/interop-document.js';

function documentWith(
    security: InteropDocument['security'],
    defaultSecurity: string[] = [],
    asked: (string[] | null)[] = [],
): InteropDocument {
    return documentOf({
        name: 'Pets',
        sourceId: 'abc',
        security,
        defaultSecurity,
        operations: asked.map(operationAsking),
    });
}

function operationAsking(security: string[] | null): InteropOperation {
    return {
        name: 'op',
        channel: '/x',
        direction: 'outgoing',
        security: [],
        http: { method: 'GET', path: '/x', tags: [], parameters: [], responses: [], security },
        extras: {},
    };
}

const BASIC = { type: 'http', extras: { scheme: 'basic' } };
const BEARER = { type: 'http', extras: { scheme: 'bearer' } };
const DIGEST = { type: 'http', extras: { scheme: 'digest' } };

describe('the auth of the workspace an OpenAPI document asks for', () => {
    it('takes the first scheme of the global security', () => {
        const security = { a: BASIC, b: BEARER };

        expect(workspaceAuthOf(documentWith(security, ['b'], [['a'], ['a']]))?.name).toBe('b');
        expect(workspaceAuthOf(documentWith(security, ['missing', 'b']))?.name).toBe('b');
    });

    it.each([
        ['most operations ask for', [['b'], ['a'], ['b']], 'b'],
        ['half of them ask for', [['b'], null], 'b'],
        ['was asked first of a tie', [['b'], ['a']], 'b'],
        ['fewer than half ask for, which is none', [['a'], null, []], undefined],
        ['only a second requirement names, which is none', [['missing', 'a']], undefined],
        ['nobody asks for, only declared, which is none', [null, []], undefined],
    ])('else takes the scheme %s', (_rule, asked, name) => {
        const security = { a: BASIC, b: BEARER };

        expect(workspaceAuthOf(documentWith(security, [], asked))?.name).toBe(name);
    });

    it('writes it as the auth of the workspace file, owned by this document', () => {
        const [resource] = workspaceResourceOf(documentWith({ a: BEARER }, ['a']));

        expect(resource).toMatchObject({
            place: 'workspace',
            itemKind: null,
            route: '.',
            name: 'Pets',
            fields: { auth: { type: 'bearer', token: '{{token}}' } },
            origin: { kind: 'openapi', sourceId: 'abc' },
            degradations: [],
        });
        expect(resource?.origin.fingerprint).toMatch(/^[0-9a-f]{16}$/u);
    });

    it('writes nothing for a document with no security, or one that Mandor cannot hold', () => {
        expect(workspaceResourceOf(documentWith({}))).toEqual([]);
        expect(workspaceResourceOf(documentWith({ d: DIGEST }, ['d']))).toEqual([]);
    });

    it('says in the notes why a scheme did not enter, and nothing when nothing is wrong', () => {
        expect(workspaceAuthNotesOf(documentWith({ d: DIGEST }, ['d']))).toEqual([
            degradation('securityHttpUnsupported', { name: 'd', scheme: 'digest' }),
        ]);
        expect(workspaceAuthNotesOf(documentWith({ a: BASIC }, ['a']))).toEqual([]);
        expect(workspaceAuthNotesOf(documentWith({}))).toEqual([]);
    });
});
