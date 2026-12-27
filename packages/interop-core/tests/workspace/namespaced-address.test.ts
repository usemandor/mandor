import { describe, expect, it } from 'vitest';

import { namespacedAddress } from '../../src/workspace/namespaced-address.js';

describe('the address that joins a namespace', () => {
    it.each([
        ['https://a.test', '/chat', 'https://a.test/chat'],
        ['https://a.test/', '/chat', 'https://a.test/chat'],
        ['https://a.test/chat', '/chat', 'https://a.test/chat'],
        ['http://chat', '/chat', 'http://chat/chat'],
        ['{{chatUrl}}', '/agents', '{{chatUrl}}/agents'],
        ['https://a.test?x=1', '/chat', 'https://a.test/chat?x=1'],
        ['https://a.test', '/', 'https://a.test'],
        ['https://a.test', undefined, 'https://a.test'],
    ])('%s with %s is %s', (url, namespace, address) => {
        expect(namespacedAddress(url, namespace)).toBe(address);
    });
});
