import { describe, expect, it } from 'vitest';

import { documentToInterop } from '../../../src/asyncapi/import/document-to-interop.js';
import { importResourcesOf } from '../../../src/asyncapi/import/import-resources.js';

// What `channel-parameters` writes, read where a person finds it: the item and the notes.
async function imported(document: object) {
    const ir = await documentToInterop(JSON.stringify(document));
    const items = importResourcesOf(ir).filter(({ place }) => place === 'item');

    return { notes: ir.notes, items };
}

const DICHO = { payload: { type: 'string' } };

describe('the parameters of a channel', () => {
    it('fill its address with their default, or a variable without one, and say which', async () => {
        const { notes, items } = await imported({
            asyncapi: '3.0.0',
            info: { title: 'Salas', version: '1' },
            operations: { tells: { action: 'receive', channel: { $ref: '#/channels/sala' } } },
            channels: {
                sala: {
                    address: 'sala/{id}/{lang}',
                    parameters: { id: { $ref: '#/components/parameters/id' }, lang: {} },
                    messages: { dicho: DICHO },
                },
            },
            components: { parameters: { id: { default: '7' } } },
        });

        expect(items.map(({ name, fields }) => [name, fields['channel']])).toEqual([
            ['sala/{id}/{lang}', 'sala/7/{{lang}}'],
        ]);
        expect(notes).toEqual([
            {
                code: 'channelParametersFilled',
                values: { channel: 'sala', values: 'id = 7, lang = {{lang}}' },
            },
        ]);
    });

    it('take the default a 2.x document writes in the schema of the parameter', async () => {
        const { items } = await imported({
            asyncapi: '2.6.0',
            info: { title: 'Salas', version: '1' },
            channels: {
                'sala/{id}': {
                    parameters: { id: { schema: { type: 'integer', default: 0 } } },
                    publish: { message: DICHO },
                },
            },
        });

        expect(items[0]?.fields['channel']).toBe('sala/0');
    });
});
