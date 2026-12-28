import { asWritten } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { listOfRows, sameNamed } from '../../../src/openapi/export/parameter-lists.js';

function row(name: string, value: string, extra: Record<string, unknown> = {}) {
    return { name, in: 'query' as const, required: false, value, ...extra };
}

describe('the rows a document says as one parameter', () => {
    it('are all of them when none is sent', () => {
        const rows = [row('a', '1', { enabled: false }), row('a', '2', { enabled: false })];

        expect(sameNamed(rows)).toEqual([rows]);
    });

    it('keep the definitions of a row where its references look for them', () => {
        const schema = '{"$ref":"#/$defs/Id","$defs":{"Id":{"type":"string"}}}';

        expect(listOfRows([row('a', '1', { schema }), row('a', '2')], asWritten)?.schema).toEqual({
            type: 'array',
            items: { $ref: '#/$defs/Id' },
            $defs: { Id: { type: 'string' } },
        });
    });

    it('send no item for a list with no value, and join an exploded one a row holds with commas', () => {
        const schema = '{"type":"array"}';

        expect(listOfRows([row('a', '', { schema })], asWritten)?.values).toEqual([]);
        expect(listOfRows([row('a', 'x,y', { schema, explode: true })], asWritten)).toMatchObject({
            values: ['x', 'y'],
            explode: false,
        });
    });

    it('are no list for a name of the path', () => {
        expect(
            listOfRows([{ ...row('a', '1'), in: 'path' }, row('a', '2')], asWritten),
        ).toBeUndefined();
    });
});
