// What `test_connection` answers for a server that turns the handshake down: `socket-opening.ts`
// against a real server on the loopback.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { startRefusingServer } from '../../../../../../packages/transport-async/tests/support/refusing-server.js';
import {
    type ConnectionFixture,
    startConnectionFixture,
} from '../../support/connection-fixture.js';
import { SECRET } from '../../support/runs.js';

let fixture: ConnectionFixture;
let close: (() => Promise<void>) | undefined;

beforeEach(async () => {
    fixture = await startConnectionFixture();
});

afterEach(async () => {
    await fixture.stop();
    await close?.();
});

describe('a test of a connection the server refuses', () => {
    it('says what the server answered, a secret it echoes withheld', async () => {
        const refusing = await startRefusingServer({
            status: 401,
            body: `token vencido: ${SECRET}`,
        });

        close = () => refusing.close();
        await fixture.environment([{ name: 'token', value: '', enabled: true, secret: true }]);
        await fixture.connection('expired', {
            url: refusing.wsUrl,
            headers: [{ enabled: true, key: 'authorization', value: 'Bearer {{token}}' }],
        });

        const raw = await fixture.session.call('test_connection', { id: 'chat/expired' });

        expect(raw.text).toContain('HTTP 401 Unauthorized');
        expect(raw.text).toContain('token vencido: [redacted]');
        expect(raw.text).not.toContain(SECRET);
    });
});
