import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { readPins, writePins } from '../../src/pins/pins-file.js';
import { renamePin } from '../../src/pins/rename-pin.js';

const RENAMED = { area: 'models', from: 'Order.model.yaml', to: 'Purchase.model.yaml' };

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-rename-pin-'));
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('a pin of what is renamed', () => {
    it('follows the new name, where it was, and leaves every other list alone', async () => {
        const pins = { docs: ['Order.model.yaml'], models: ['Order.model.yaml', 'sales'] };

        await writePins(root, 'ws', pins);
        await renamePin(root, 'ws', RENAMED);

        await expect(readPins(root, 'ws')).resolves.toEqual({
            docs: ['Order.model.yaml'],
            models: ['Purchase.model.yaml', 'sales'],
        });
    });

    it.each([undefined, { models: 'Order.model.yaml' }, { models: ['sales'] }])(
        'writes nothing over %j, which does not pin it',
        async (pins) => {
            if (pins !== undefined) {
                await writePins(root, 'ws', pins);
            }

            await renamePin(root, 'ws', RENAMED);

            await expect(readPins(root, 'ws')).resolves.toEqual(pins);
        },
    );
});
