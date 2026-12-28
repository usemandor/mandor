import type { InteropOperation } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { sharedResponses } from '../../../src/openapi/export/shared-responses.js';

/** An operation whose 401 comes from the level of that name. */
function taking(path: string, level: string): InteropOperation {
    return {
        name: path,
        channel: path,
        direction: 'outgoing',
        security: [],
        extras: {},
        http: {
            method: 'GET',
            path,
            tags: [],
            parameters: [],
            responses: [],
            security: null,
            commonResponses: { '401': level },
        },
    };
}

function answering(description: string): Record<string, unknown> {
    return { get: { responses: { '401': { description } } } };
}

describe('the responses a document shares', () => {
    it('are written once, and two of one name that differ keep a name each', () => {
        const paths = {
            '/a': answering('Sign in'),
            '/b': answering('Sign in'),
            '/c': answering('Sign in as staff'),
        };
        const operations = [
            taking('/a', 'NoSession'),
            taking('/b', 'NoSession'),
            taking('/c', 'NoSession'),
        ];
        const components = sharedResponses(operations, paths);
        const called = Object.values(paths).map(
            (path) => (path['get'] as { responses: Record<string, unknown> }).responses['401'],
        );

        expect(Object.keys(components)).toHaveLength(2);
        expect(called[0]).toEqual({ $ref: '#/components/responses/NoSession' });
        expect(called[1]).toEqual(called[0]);
        expect(called[2]).not.toEqual(called[0]);
    });
});
