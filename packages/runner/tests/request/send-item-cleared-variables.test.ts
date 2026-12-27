import { afterEach, describe, expect, it } from 'vitest';

import { approvedScripts } from './support/approved-scripts.js';
import { startSendFixture, type SendFixture } from './support/send-fixture.js';

let fixture: SendFixture;

afterEach(async () => {
    await fixture.stop();
});

describe('what the scripts of an answer set', () => {
    /** The environment was deleted, or what scripts set was forgotten, while the send flew. */
    it('keeps nothing they set in a place that was cleared after the send began', async () => {
        const approved = approvedScripts();
        const place = { origin: 'local', workspaceId: 'payments', environmentId: 'local' };

        fixture = await startSendFixture(approved, {
            route: ({ url }) => {
                // Only the send under test: the one that settles would clear what it left.
                if (url === '/echo?first') {
                    approved.scriptVariables.clear(place);
                }

                return false;
            },
        });
        await fixture.send({
            url: '{{baseUrl}}/echo?first',
            scripts: { onResponse: { source: "mandor.variables.set('tok', 'late');" } },
        });
        // Without scripts of its own, it only waits for those of the answer before it.
        await fixture.send({ url: '{{baseUrl}}/echo' }, { skipScripts: true });

        expect(fixture.told.filter((push) => push.phase === 'response')).toHaveLength(1);
        expect(approved.scriptVariables.values(place)).toEqual({});
    });
});
