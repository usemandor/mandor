import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SECRET } from '../request/support/send-fixture.js';
import { startRunFixture, type RunFixture } from './support/run-fixture.js';

let fixture: RunFixture;

beforeEach(async () => {
    fixture = await startRunFixture({
        route: (request, response) => {
            if (request.url !== '/callback') {
                return false;
            }

            response.writeHead(302, { location: `miapp://cb?code=${SECRET}` }).end();

            return true;
        },
    });
    await fixture.file('orders/collection.yaml', 'name: Orders\norder: [login]\n');
});

afterEach(async () => {
    await fixture.stop();
});

describe('a redirect to what is no HTTP', () => {
    it('is the answer of its step, which says where it led with its secrets hidden', async () => {
        await fixture.request('orders/login', {
            name: 'Login',
            url: `${fixture.server.origin}/callback`,
            headers: [{ key: 'Authorization', value: 'Bearer {{token}}', enabled: true }],
        });

        const run = await fixture.run({ path: 'orders/login' });
        const step = run.ok ? run.value.steps[0] : undefined;

        expect(step).toMatchObject({ status: 302, passed: true, error: null });
        expect(step?.redirectNotFollowed).toMatch(/^miapp:\/\/cb\?code=/);
        expect(step?.redirectNotFollowed).not.toContain(SECRET);
    });
});
