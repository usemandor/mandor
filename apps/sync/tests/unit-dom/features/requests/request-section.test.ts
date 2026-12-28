import {
    createRequestItem,
    GRAPHQL_REQUEST_ITEM_KIND,
    graphqlRequestItemSchema,
    REQUEST_ITEM_KIND,
    type SendableItem,
} from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import {
    DEFAULT_REQUEST_SECTION,
    defaultSectionOf,
    GRAPHQL_REQUEST_SECTIONS,
    openSectionOf,
    REQUEST_SECTIONS,
    sectionsOf,
} from '../../../../src/renderer/features/requests/lib/request-section.js';

function http(name: string): SendableItem & { kind: typeof REQUEST_ITEM_KIND } {
    return { kind: REQUEST_ITEM_KIND, ...createRequestItem({ name }) };
}

const PLAIN = http('plain');
const GRAPHQL: SendableItem = {
    kind: GRAPHQL_REQUEST_ITEM_KIND,
    ...graphqlRequestItemSchema.parse({ name: 'graphql' }),
};
const WITH_PATH = {
    ...http('with path'),
    pathParams: [{ enabled: true, key: 'petId', value: '' }],
};
const WITH_EXAMPLES = {
    ...http('with examples'),
    examples: [{ body: '{}', contentType: 'application/json', name: '', status: '200' }],
};
const WITH_SCRIPTS = {
    ...http('with scripts'),
    scripts: { onResponse: { source: 'a()' } },
};

describe('the sections of a request', () => {
    it('opens on the query, the smallest thing to fix when a send went wrong', () => {
        expect(DEFAULT_REQUEST_SECTION).toBe('params');
    });

    it('lists the halves of the request, in the order of the tools people come from, the schema before the body', () => {
        expect(REQUEST_SECTIONS).toEqual([
            'doc',
            'params',
            'auth',
            'headers',
            'schema',
            'body',
            'scripts',
            'settings',
        ]);
    });

    it('shows the schema beside a json body, and beside any body once a schema is written', () => {
        const json = { ...PLAIN, body: { content: '', type: 'json' as const } };

        expect(sectionsOf(PLAIN)).not.toContain('schema');
        expect(sectionsOf(json)).toEqual([
            'doc',
            'params',
            'auth',
            'headers',
            'schema',
            'body',
            'scripts',
            'settings',
        ]);
        expect(sectionsOf({ ...PLAIN, bodySchema: '{}' })).toContain('schema');
        expect(sectionsOf({ ...PLAIN, bodySchema: '  ' })).not.toContain('schema');
    });

    it('keeps the path inside the params, and always has the scripts', () => {
        expect(sectionsOf(PLAIN)).toEqual([
            'doc',
            'params',
            'auth',
            'headers',
            'body',
            'scripts',
            'settings',
        ]);
        expect(sectionsOf(WITH_PATH)).toEqual(sectionsOf(PLAIN));
        expect(sectionsOf(WITH_EXAMPLES)).toEqual(sectionsOf(PLAIN));
        expect(sectionsOf(WITH_SCRIPTS)).toEqual(sectionsOf(PLAIN));
    });

    it('draws the remembered section, or the first one when it is gone', () => {
        expect(openSectionOf('headers', PLAIN)).toBe('headers');
        expect(openSectionOf('path', PLAIN)).toBe('params');
        expect(openSectionOf('path', GRAPHQL)).toBe('params');
        expect(openSectionOf('nonsense', PLAIN)).toBe('params');
    });
});

describe('the sections of a GraphQL request', () => {
    it('has the operation and the schema it is checked against, and no body', () => {
        expect(GRAPHQL_REQUEST_SECTIONS).toEqual([
            'doc',
            'query',
            'params',
            'auth',
            'headers',
            'schema',
            'scripts',
            'settings',
        ]);
        expect(sectionsOf(GRAPHQL)).toEqual([
            'doc',
            'query',
            'params',
            'auth',
            'headers',
            'schema',
            'scripts',
            'settings',
        ]);
    });

    it('opens on the operation, where the work is', () => {
        expect(defaultSectionOf(GRAPHQL)).toBe('query');
        expect(defaultSectionOf(PLAIN)).toBe('params');
        expect(openSectionOf('body', GRAPHQL)).toBe('query');
        expect(openSectionOf('schema', GRAPHQL)).toBe('schema');
    });
});
