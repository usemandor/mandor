import { describe, expect, it } from 'vitest';

import { loadReflectionContract } from '../../src/reflection/load-reflection-contract.js';
import { startReflectionServer } from '../support/reflection-server.js';
import { started } from '../support/started.js';

describe('the questions of a reading', () => {
    it('asks nothing about a service a file already declared', async () => {
        const server = await started(
            startReflectionServer({ services: ['shop.Shop', 'shop.Hidden'], closure: true }),
        );
        const { contract, missing } = await loadReflectionContract({ url: server.url });

        expect(server.asked).toMatchObject([
            { listServices: '*' },
            { fileContainingSymbol: 'shop.Shop' },
        ]);
        expect(server.asked).toHaveLength(2);
        expect(missing).toEqual([]);
        expect(contract.services.map((service) => service.name)).toEqual([
            'shop.Shop',
            'shop.Hidden',
        ]);
    });
});
