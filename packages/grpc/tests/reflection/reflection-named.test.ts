import { describe, expect, it } from 'vitest';

import { loadReflectionContract } from '../../src/reflection/load-reflection-contract.js';
import { startReflectionServer, type ReflectionSettings } from '../support/reflection-server.js';
import { started } from '../support/started.js';

async function readOnly(services: readonly string[], settings: ReflectionSettings = {}) {
    const server = await started(startReflectionServer(settings));
    const loaded = await loadReflectionContract({ url: server.url, services });
    const names = loaded.contract.services.map((service) => service.name);

    return { server, names, ...loaded };
}

describe('a reading of the services it is asked for', () => {
    it('asks for each one and the imports it lacks, never for the list', async () => {
        const { server, names, missing, contract } = await readOnly(['shop.Shop']);

        expect(server.asked).toHaveLength(5);
        expect(server.asked).toMatchObject([
            { fileContainingSymbol: 'shop.Shop' },
            { fileByFilename: 'money.proto' },
            { fileByFilename: 'google/protobuf/timestamp.proto' },
            { fileByFilename: 'google/protobuf/any.proto' },
            { fileByFilename: 'google/protobuf/wrappers.proto' },
        ]);
        expect(names).toEqual(['shop.Shop']);
        expect(missing).toEqual([]);
        expect(contract.describeMessage('shop.Item').fields).not.toHaveLength(0);
    });

    it('asks once for two that one file declares', async () => {
        const { server, names } = await readOnly(['shop.Shop', 'shop.Hidden'], { closure: true });

        expect(server.asked).toHaveLength(1);
        expect(names).toEqual(['shop.Shop', 'shop.Hidden']);
    });

    it('names one the server does not know in the words of the server', async () => {
        const { names, missing } = await readOnly(['shop.Ghost', 'shop.Shop']);

        expect(names).toEqual(['shop.Shop']);
        expect(missing).toEqual([{ service: 'shop.Ghost', reason: 'not found' }]);
    });

    it('tells one the server will not describe from one it does not have', async () => {
        const errorResponse = { errorCode: 7, errorMessage: 'permission denied' };
        const { missing } = await readOnly(['shop.Shop'], {
            answer: () => ({ errorResponse }),
        });

        expect(missing).toStrictEqual([
            { service: 'shop.Shop', reason: 'permission denied', denied: true },
        ]);
    });

    it('is no failure when the server knows none of them', async () => {
        const { names, missing } = await readOnly(['shop.Ghost']);

        expect(names).toEqual([]);
        expect(missing).toEqual([{ service: 'shop.Ghost', reason: 'not found' }]);
    });

    it('falls back to v1alpha the same', async () => {
        const settings = { versions: ['v1alpha'], closure: true };
        const { server, version } = await readOnly(['shop.Shop'], settings);

        expect(version).toBe('v1alpha');
        expect(server.asked).toMatchObject([{ fileContainingSymbol: 'shop.Shop' }]);
        expect(server.asked).toHaveLength(1);
    });
});
