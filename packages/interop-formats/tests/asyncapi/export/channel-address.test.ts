import { describe, expect, it } from 'vitest';

import { documentYamlOf } from '@mandor/interop-core';
import { irToDocument } from '../../../src/asyncapi/export/interop-to-document.js';
import { documentToInterop } from '../../../src/asyncapi/import/document-to-interop.js';
import { importResourcesOf } from '../../../src/asyncapi/import/import-resources.js';

// What `channel-address` writes: the variables of an address, as parameters of the channel.
async function writtenOf(held: string, protocol: string) {
    const ir = await documentToInterop(
        JSON.stringify({
            asyncapi: '3.0.0',
            info: { title: 'Salas', version: '1' },
            servers: { uno: { host: 'a.test', protocol } },
            operations: { tells: { action: 'receive', channel: { $ref: '#/channels/sala' } } },
            channels: {
                sala: {
                    address: 'sala',
                    messages: { dicho: { payload: { type: 'string' } } },
                },
            },
        }),
    );
    const channels = ir.channels.map((channel) => ({ ...channel, address: held }));
    const document = irToDocument({ ...ir, channels });
    const again = await documentToInterop(documentYamlOf(document));
    const item = importResourcesOf(again).find(({ place }) => place === 'item');

    return { channels: document['channels'], item };
}

describe('the address of a channel with a variable in it', () => {
    it.each([
        ['ws', 'channel', 'sala/{{lang}}', 'sala/{lang}'],
        ['socket.io', 'event', 'sala.{{lang}}', 'sala.{lang}'],
    ])('leaves as a parameter and comes back: %s', async (protocol, field, held, written) => {
        const { channels, item } = await writtenOf(held, protocol);

        expect(channels).toMatchObject({
            sala: { address: written, parameters: { lang: {} } },
        });
        expect(item?.fields[field]).toBe(held);
    });

    it.each(['$guid', 'sala.id'])('declares a variable of any name: %s', async (name) => {
        const { channels, item } = await writtenOf(`sala/{{${name}}}`, 'ws');

        expect(channels).toMatchObject({ sala: { address: `sala/{${name}}` } });
        expect(channels).toHaveProperty(['sala', 'parameters', name], {});
        expect(item?.fields['channel']).toBe(`sala/{{${name}}}`);
    });
});
