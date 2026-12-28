import { describe, expect, it } from 'vitest';

import { newWebHost } from '../../src/engine/web-host.js';

function asked(request: Record<string, unknown>): Record<string, unknown> {
    return JSON.parse(newWebHost().ask(JSON.stringify(request))) as Record<string, unknown>;
}

describe('newWebHost', () => {
    it('reads the parts of a URL as Node does', () => {
        expect(asked({ op: 'url', input: 'b?x=1', base: 'https://A.test:443/a/' })).toMatchObject({
            href: 'https://a.test/a/b?x=1',
            port: '',
            search: '?x=1',
        });
    });

    it('writes a part and leaves what the URL does not take', () => {
        expect(
            asked({ op: 'set', href: 'https://a.test/', part: 'port', value: '8080' }),
        ).toMatchObject({ href: 'https://a.test:8080/' });
    });

    it.each([
        [{ op: 'url', input: 'nope' }, 'url'],
        [{ op: 'decoder', label: 'latin1', fatal: false, ignoreBOM: false }, 'label'],
    ])('says what %o cannot do', (request, error) => {
        expect(asked(request)).toEqual({ error });
    });

    it('decodes in pieces, keeping what a cut character left', () => {
        const host = newWebHost();
        const ask = (request: object): Record<string, unknown> =>
            JSON.parse(host.ask(JSON.stringify(request))) as Record<string, unknown>;
        const made = ask({ op: 'decoder', label: 'utf8', fatal: false, ignoreBOM: false });
        const first = ask({ op: 'decode', id: made['id'], hex: 'e2', stream: true });
        const rest = ask({ op: 'decode', id: made['id'], hex: '82ac', stream: false });

        expect([first['text'], rest['text']]).toEqual(['', '€']);
    });

    it('knows no decoder of a label that names no encoding', () => {
        const request = { op: 'decoder', label: 'nope', fatal: false, ignoreBOM: false };

        expect(asked(request)).toEqual({ error: 'label' });
    });
});
