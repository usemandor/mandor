import { describe, expect, it } from 'vitest';

import { httpStall, isSshUrl, sshStallCommand } from '../../src/git/stall.js';

describe('what gives up a transfer that stops', () => {
    it('tells http to give up under a byte a second for a minute', () => {
        expect(httpStall()).toEqual(['http.lowSpeedLimit=1', 'http.lowSpeedTime=60']);
    });

    it('tells ssh to give up a host that is silent for a minute', () => {
        expect(sshStallCommand()).toBe(
            'ssh -o ConnectTimeout=60 -o ServerAliveInterval=15 -o ServerAliveCountMax=4',
        );
    });

    it.each([
        'ssh://git@example.test/team.git',
        'git+ssh://example.test/team.git',
        'git@example.test:team.git',
        'example.test:team.git',
    ])('takes %s for an address of ssh', (url) => {
        expect(isSshUrl(url)).toBe(true);
    });

    it.each([
        'https://example.test/team.git',
        'http://user@127.0.0.1:8080/team.git',
        'file:///repos/team.git',
        'C:\\repos\\team.git',
        '/repos/team.git',
        '../team.git',
    ])('does not take %s for one', (url) => {
        expect(isSshUrl(url)).toBe(false);
    });
});
