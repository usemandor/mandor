import { describe, expect, it } from 'vitest';

import { ProxyDialError } from '../../src/client/proxy-dial-error.js';
import { dialRefusalOf } from '../../src/manager/dial-refusal.js';

describe('a dial that threw before anything was live', () => {
    it('turns the open down with the reason the failure names', () => {
        const thrown = new ProxyDialError('proxy-url', 'the proxy URL is not valid');

        expect(dialRefusalOf(thrown)).toMatchObject({
            name: 'SocketOpenError',
            reason: 'proxy-url',
            cause: thrown,
        });
    });

    it('leaves what names no reason as it was raised', () => {
        const thrown = new Error('something else');

        expect(dialRefusalOf(thrown)).toBe(thrown);
    });
});
