import { describe, expect, it } from 'vitest';

import { historyPrunedPushSchema } from '../../src/index.js';

const ID = '0b7d3c9a-1f2e-4a6b-8c4d-5e6f7a8b9c0d';

describe('the push of history:pruned', () => {
    it('names the workspace and the sends that left it', () => {
        const push = { workspaceId: 'payments', removed: [ID] };

        expect(historyPrunedPushSchema.parse(push)).toEqual(push);
    });

    it('refuses a send that is not named by its id', () => {
        const push = { workspaceId: 'payments', removed: ['../x'] };

        expect(historyPrunedPushSchema.safeParse(push).success).toBe(false);
    });
});
