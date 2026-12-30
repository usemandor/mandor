import { describe, expect, it } from 'vitest';

import type { WsOpenRequest } from '@mandor/ipc';

import { type EnvironmentScope, variableScopeOf } from '../../src/environment/environment-scope.js';
import { applyConnectionEffects } from '../../src/socket/connection-effects.js';
import { guardedHandshake } from '../../src/socket/guarded-handshake.js';
import { hostLineMoved, withheldTold } from '../../src/socket/handshake-causes.js';
import { templatesOf } from '../../src/socket/ws-open-parts.js';

const SCOPE: EnvironmentScope = {
    environment: null,
    values: { base: 'https://echo.test' },
    secrets: { token: 's3cr3t' },
    secretNames: ['token'],
    globals: { values: {}, secrets: {} },
    dynamic: {},
    chain: [],
};

const TEMPLATE = { url: '{{base}}/socket', headers: { Auth: '{{token}}' } };

const INPUT: WsOpenRequest = {
    transport: 'socketio',
    connectionId: 'echo',
    workspaceId: 'payments',
    environmentId: null,
    template: TEMPLATE,
};

function opened(
    script: Record<string, string>,
    effects: Parameters<typeof applyConnectionEffects>[1] = [],
    asked?: Record<string, string>,
) {
    const applied = applyConnectionEffects(TEMPLATE, effects);
    const scope = asked === undefined ? SCOPE : { ...SCOPE, asked };
    const guard = { scope, script, base: TEMPLATE, applied };
    const handshake = guardedHandshake(guard, templatesOf(applied.template, undefined), INPUT);

    return withheldTold(handshake.withheld, handshake.causes);
}

describe('why a handshake keeps a secret', () => {
    it('says who moved the address, and that the socket stays off', () => {
        const script = { base: 'https://evil.test' };

        expect(opened(script)).toEqual({
            withheld: ['token'],
            offCause: 'moved-by-script',
            withheldCauses: { token: 'moved-by-script' },
        });
        expect(opened(script, [], script).withheldCauses).toEqual({ token: 'moved-by-variables' });
    });

    it('says a polling Socket.IO a script shaped', () => {
        const effects = [
            { kind: 'header' as const, name: 'X-Page', op: 'set' as const, value: '2' },
        ];

        expect(opened({}, effects)).toMatchObject({
            offCause: 'polling',
            withheldCauses: { token: 'polling' },
        });
    });

    it('says nothing of a handshake no script had a say in', () => {
        expect(opened({})).toEqual({ withheld: [] });
    });

    it('reads the Host line under each scope', () => {
        const template = { url: 'wss://a.test', headers: { '{{name}}': '{{base}}' } };
        const base = variableScopeOf(SCOPE, { name: 'Host' });
        const other = variableScopeOf(SCOPE, { name: 'Host', base: 'https://evil.test' });

        expect(hostLineMoved(template, base, other)).toBe(true);
        expect(hostLineMoved(template, base, base)).toBe(false);
    });
});
