import { describe, expect, it } from 'vitest';

import { spotOfPointer } from '../../src/lib/spot-of-pointer.js';

function spot(pointer: string) {
    return spotOfPointer(pointer.split('/').slice(1));
}

describe('where a call to a model takes', () => {
    it.each([
        ['/bodySchema', { section: 'schema', part: 'schema' }],
        ['/body/fields/order/schema', { section: 'body', part: 'fields', row: 'order' }],
        ['/headers/X-Shop/schema', { section: 'headers', part: 'headers', row: 'X-Shop' }],
        ['/query/page/schema', { section: 'params', part: 'query', row: 'page' }],
        ['/params/page/schema', { section: 'params', part: 'query', row: 'page' }],
        ['/pathParams/id/schema', { section: 'params', part: 'path', row: 'id' }],
    ])('shows the part of a request for %s', (pointer, expected) => {
        expect(spot(pointer)).toEqual(expected);
    });

    it('turns the sheet of a message to its schema, written', () => {
        expect(spot('/schema')).toEqual({
            section: 'schema',
            strips: { sheet: 'schema', 'sheet-mode': 'write' },
            part: 'schema',
        });
    });

    it('shows the script of the moment that calls it', () => {
        expect(spot('/scripts/onResponse/source')).toEqual({
            section: 'scripts',
            strips: { scripts: 'onResponse' },
            part: 'script',
            row: 'onResponse',
        });
    });

    it('picks a common response by its name, on its schema or its headers', () => {
        expect(spot('/responses/Not%allowed/schema')).toEqual({
            section: 'responses',
            strips: {
                'folder-response': 'Not%allowed',
                'folder-response-section': 'schema',
            },
            part: 'response-schema',
            row: undefined,
        });
        expect(spot('/responses/a:b/headers/X-Trace/schema')).toEqual({
            section: 'responses',
            strips: { 'folder-response': 'a-b', 'folder-response-section': 'headers' },
            part: 'response-headers',
            row: 'X-Trace',
        });
    });

    it('opens the example that answers with it', () => {
        expect(spot('/examples/Created/schema')).toEqual({
            strips: { example: 'schema' },
            part: 'response-schema',
            row: undefined,
            example: 'Created',
        });
        expect(spot('/examples/Created/headers/X-Trace/schema')).toEqual({
            strips: { example: 'headers' },
            part: 'response-headers',
            row: 'X-Trace',
            example: 'Created',
        });
    });

    it('opens the request an example keeps changed on its own part', () => {
        expect(spot('/examples/Created/request/query/page/schema')).toEqual({
            section: 'params',
            part: 'query',
            row: 'page',
            example: 'Created',
        });
    });

    it('goes no further than the thing for what no part paints', () => {
        expect(spot('/elsewhere')).toBeUndefined();
        expect(spot('/responses/x/body')).toBeUndefined();
        expect(spot('/examples/x/body')).toBeUndefined();
        expect(spot('/examples/x/request/elsewhere')).toBeUndefined();
    });
});
