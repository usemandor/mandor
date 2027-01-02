import { describe, expect, it } from 'vitest';

import { settingsBesideOf } from '../../src/workspace/connection-beside-settings.js';

const CONNECTION = {
    id: 'chat',
    name: 'Chat',
    transport: 'socketio' as const,
    url: 'https://chat.test',
    headers: [],
    environmentId: null,
};

describe('what goes beside the server of a connection', () => {
    it('is nothing for a connection with no rows and no settings', () => {
        const plain = { ...CONNECTION, params: [], socketio: {}, websocket: {} };

        expect(settingsBesideOf(plain)).toEqual({});
    });

    it('keeps of the handshake auth the names and the variables, never a literal value', () => {
        const auth = { token: '{{token}}', mixed: 'Bearer {{token}}', plain: 'literal' };

        expect(settingsBesideOf({ ...CONNECTION, socketio: { auth } }).socketio).toEqual({
            auth: { token: '{{token}}', mixed: '', plain: '' },
        });
    });

    it('keeps of an entry switched off the name too', () => {
        const disabledAuth = { token: 'literal' };

        expect(settingsBesideOf({ ...CONNECTION, socketio: { disabledAuth } }).socketio).toEqual({
            disabledAuth: { token: '' },
        });
    });

    it('says that the person chose no auth, and nothing of any other', () => {
        expect(settingsBesideOf({ ...CONNECTION, auth: { type: 'none' } })).toEqual({
            auth: { type: 'none' },
        });
        expect(settingsBesideOf({ ...CONNECTION, auth: { inherit: true } })).toEqual({});
        expect(
            settingsBesideOf({ ...CONNECTION, auth: { type: 'bearer', token: 'literal' } }),
        ).toEqual({});
    });

    it('never says that a certificate goes unchecked', () => {
        expect(
            settingsBesideOf({ ...CONNECTION, websocket: { verifyCertificate: false } }),
        ).toEqual({});
        expect(
            settingsBesideOf({
                ...CONNECTION,
                websocket: { verifyCertificate: false, maximumMessageSizeKiB: 64 },
            }),
        ).toEqual({ websocket: { maximumMessageSizeKiB: 64 } });
        expect(settingsBesideOf({ ...CONNECTION, socketio: { verifyCertificate: false } })).toEqual(
            {},
        );
        expect(
            settingsBesideOf({
                ...CONNECTION,
                socketio: { verifyCertificate: false, namespace: '/desk' },
            }),
        ).toEqual({ socketio: { namespace: '/desk' } });
    });
});
