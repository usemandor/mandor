import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SECRET } from '../request/support/send-fixture.js';
import { type RunFixture, startRunFixture } from './support/run-fixture.js';

const SKU = JSON.stringify({
    type: 'object',
    required: ['sku'],
    properties: { sku: { type: 'string' }, units: { type: 'integer' } },
});

let fixture: RunFixture;

beforeEach(async () => {
    fixture = await startRunFixture();
});

afterEach(async () => {
    await fixture.stop();
});

async function sending(content: string) {
    await fixture.file('orders/collection.yaml', 'name: Orders\norder: [create]\n');
    await fixture.request('orders/create', {
        method: 'POST',
        url: '{{baseUrl}}/orders',
        body: { type: 'json', content },
        bodySchema: SKU,
    });

    const result = await fixture.run({ path: 'orders/create', contract: true });

    if (!result.ok) {
        throw new Error(result.error.message);
    }

    const step = result.value.steps[0];

    expect(step?.error).toBeNull();

    return step;
}

describe('a run that checks what left', () => {
    it('names what the body that left lacks, beside the verdict on the answer', async () => {
        const step = await sending('{"units":1}');

        expect(step?.contract?.result).toBe('undocumented');
        expect(step?.contract?.sentBody?.differences.map(({ field }) => field)).toEqual(['/sku']);
        expect(step?.passed).toBe(true);
    });

    it('says nothing of a body that meets its schema', async () => {
        const step = await sending('{"sku":"tea"}');

        expect(step?.contract).toEqual({ result: 'undocumented' });
    });

    it('never tells a secret the body carried', async () => {
        const step = await sending('{"sku":"tea","units":"{{token}}"}');

        expect(step?.contract?.sentBody?.differences).toHaveLength(1);
        expect(JSON.stringify(step)).not.toContain(SECRET);
    });
});
