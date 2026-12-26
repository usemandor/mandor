import { describe, expect, it } from 'vitest';

import { exportProgressPushSchema } from '../../src/export/export-progress.js';

describe('the progress of writing an export', () => {
    it('lists each document by name with how far it is', () => {
        const push = { documents: [{ name: 'Pagos', state: 'running' as const }] };

        expect(exportProgressPushSchema.parse(push)).toEqual(push);
    });

    it('takes a document with no name of its own, for the window to name', () => {
        const push = { documents: [{ name: null, state: 'waiting' as const }] };

        expect(exportProgressPushSchema.parse(push)).toEqual(push);
    });

    it('takes no other state, and no path', () => {
        const stranger = { documents: [{ name: 'Pagos', state: 'failed' }] };
        const pathed = { documents: [{ name: 'Pagos', state: 'done', path: '/a' }] };

        expect(exportProgressPushSchema.safeParse(stranger).success).toBe(false);
        expect(exportProgressPushSchema.safeParse(pathed).success).toBe(false);
    });
});
