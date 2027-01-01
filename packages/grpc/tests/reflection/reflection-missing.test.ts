import { describe, expect, it } from 'vitest';

import { loadReflectionContract } from '../../src/reflection/load-reflection-contract.js';
import { startReflectionServer } from '../support/reflection-server.js';
import { SHOP_FILES } from '../support/shop-descriptors.js';
import { started } from '../support/started.js';

const ELSEWHERE = SHOP_FILES.find((file) => file.name === 'money.proto')?.bytes;

/** What the server sends when asked for each of the services it does not declare. */
const SENT: Readonly<Record<string, Uint8Array | undefined>> = {
    'shop.Ghost': ELSEWHERE,
    'shop.Empty': new Uint8Array(),
};

describe('a listed service no file declares', () => {
    it('is named as missing, once', async () => {
        const server = await started(
            startReflectionServer({
                services: ['shop.Shop', 'shop.Ghost', 'shop.Empty', 'shop.Ghost'],
                closure: true,
                answer: ({ fileContainingSymbol }) => {
                    const bytes = SENT[fileContainingSymbol ?? ''];

                    return bytes && { fileDescriptorResponse: { fileDescriptorProto: [bytes] } };
                },
            }),
        );
        const { contract, missing } = await loadReflectionContract({ url: server.url });
        const reason = 'the server sent no file that declares it';

        expect(contract.services.map((service) => service.name)).toEqual(['shop.Shop']);
        expect(missing).toEqual([
            { service: 'shop.Ghost', reason },
            { service: 'shop.Empty', reason },
        ]);
    });
});
