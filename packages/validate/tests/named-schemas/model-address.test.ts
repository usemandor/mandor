// `model-address.ts`: the address a model is given is ours, so a person reads its name instead.
import { describe, expect, it } from 'vitest';

import { modelAddress, namingModels } from '../../src/named-schemas/model-address.js';

describe('the address of a model', () => {
    const address = modelAddress('Pedido.v2');

    it('reads back as the name, alone or with a place inside', () => {
        expect(namingModels(`cannot resolve ${address}`)).toBe('cannot resolve Pedido.v2');
        expect(namingModels(`${address}#/$defs/x and ${address}`)).toBe(
            'Pedido.v2#/$defs/x and Pedido.v2',
        );
    });

    it('keeps a file cited under it apart from the name', () => {
        expect(namingModels(`${address}x.json`)).toBe('Pedido.v2/x.json');
    });
});
