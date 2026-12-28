import { CookieJar } from 'tough-cookie';
import { describe, expect, it } from 'vitest';

import { cookieText } from '../../src/cookies/cookie-bytes.js';
import { COOKIE_BYTES, jarCookiePort } from '../../src/cookies/jar-cookie-port.js';
import { COOKIES_PER_DOMAIN } from '../../src/cookies/trim-jar.js';

describe('the port of the transport over a jar', () => {
    it('sends nothing while the jar holds nothing for the URL', async () => {
        const port = jarCookiePort(new CookieJar());

        await expect(port.header('https://a.test/')).resolves.toBeNull();
        expect(port.changed()).toBe(false);
    });

    it('keeps what an answer sets and sends it back to the URLs it matches', async () => {
        const port = jarCookiePort(new CookieJar());

        await port.store('https://a.test/login', [
            'sid=abc; Path=/; HttpOnly',
            'theme=dark; Path=/',
        ]);

        await expect(port.header('https://a.test/me')).resolves.toBe('sid=abc; theme=dark');
        await expect(port.header('https://other.test/')).resolves.toBeNull();
        expect(port.changed()).toBe(true);
    });

    it('does not send a cookie outside its path', async () => {
        const port = jarCookiePort(new CookieJar());

        await port.store('https://a.test/api/login', ['sid=abc; Path=/api']);

        await expect(port.header('https://a.test/api/me')).resolves.toBe('sid=abc');
        await expect(port.header('https://a.test/other')).resolves.toBeNull();
    });

    it('does not send a Secure cookie over plain http', async () => {
        const port = jarCookiePort(new CookieJar());

        await port.store('https://a.test/', ['sid=abc; Secure']);

        await expect(port.header('http://a.test/')).resolves.toBeNull();
    });

    it('drops a Set-Cookie it cannot take and goes on with the rest', async () => {
        const port = jarCookiePort(new CookieJar());

        await port.store('https://a.test/', ['not a cookie', 'sid=abc; Domain=other.test', 'ok=1']);

        await expect(port.header('https://a.test/')).resolves.toBe('ok=1');
    });

    it('does not say it changed when every line was refused', async () => {
        const port = jarCookiePort(new CookieJar());

        await port.store('https://a.test/', ['sid=abc; Domain=other.test']);

        expect(port.changed()).toBe(false);
    });

    it('keeps no more cookies of one domain than a browser would, the newest first', async () => {
        const jar = new CookieJar();
        const port = jarCookiePort(jar);
        const lines = Array.from(
            { length: COOKIES_PER_DOMAIN + 20 },
            (_, index) => `c${String(index)}=v`,
        );

        await port.store('https://a.test/', lines);

        const kept = (await jar.store.getAllCookies()).map((cookie) => cookie.key);

        expect(kept).toHaveLength(COOKIES_PER_DOMAIN);
        expect(kept).toContain(`c${String(COOKIES_PER_DOMAIN + 19)}`);
        expect(kept).not.toContain('c0');
    });

    /** RFC 6265bis, 5.7: a name and value past 4096 bytes together are ignored, as a browser does. */
    it('drops a cookie whose name and value pass the size a browser keeps', async () => {
        const port = jarCookiePort(new CookieJar());
        const fits = 'é'.repeat((COOKIE_BYTES - 'fits'.length) / 2);

        await port.store('https://a.test/', [`big=${'x'.repeat(COOKIE_BYTES)}`, `fits=${fits}`]);

        await expect(port.header('https://a.test/')).resolves.toBe(`fits=${fits}`);
    });

    it('lets the last line win when a server sets one name twice', async () => {
        const port = jarCookiePort(new CookieJar());

        await port.store('https://a.test/', ['sid=one', 'sid=two']);

        await expect(port.header('https://a.test/')).resolves.toBe('sid=two');
    });
});

/** A header as it crosses the wire: one character for each byte of the text. */
function onWire(text: string, encoding: 'utf8' | 'latin1' = 'utf8'): string {
    return Buffer.from(text, encoding).toString('latin1');
}

async function valuesOf(jar: CookieJar): Promise<string[]> {
    return (await jar.store.getAllCookies()).map((cookie) => cookie.value);
}

describe('a cookie beyond ASCII', () => {
    it.each([
        ['UTF-8', onWire('a=ñ😀€'), 'ñ😀€'],
        ['Latin-1', onWire('a=ñ', 'latin1'), 'ñ'],
    ])('written in %s is kept readable and goes back byte for byte', async (_how, line, value) => {
        const jar = new CookieJar();
        const port = jarCookiePort(jar);

        await port.store('https://a.test/', [line]);

        expect(await valuesOf(jar)).toEqual([value]);
        await expect(port.header('https://a.test/')).resolves.toBe(line);
    });

    it('keeps its bytes through a jar saved and read again', async () => {
        const jar = new CookieJar();
        const line = onWire('a=ñ', 'latin1');

        await jarCookiePort(jar).store('https://a.test/', [`${line}; Max-Age=600`]);

        const saved = await jar.serialize();
        const read = await CookieJar.deserialize(saved);

        await expect(jarCookiePort(read).header('https://a.test/')).resolves.toBe(line);
    });

    it('kept as text by an earlier send goes out as UTF-8', async () => {
        const jar = new CookieJar();

        await jar.setCookie('a=ñ€', 'https://a.test/');

        await expect(jarCookiePort(jar).header('https://a.test/')).resolves.toBe(onWire('a=ñ€'));
    });

    it('with a control character is never sent, and the others still are', async () => {
        const jar = new CookieJar();
        const port = jarCookiePort(jar);

        await port.store('https://a.test/', ['a=b\x7fc', 'd=e\x01f', 'ok=1']);
        await jar.setCookie('g=h\x7f', 'https://a.test/');

        await expect(port.header('https://a.test/')).resolves.toBe('ok=1');
    });

    it('past the size a browser keeps is measured by its bytes on the wire', async () => {
        const jar = new CookieJar();
        const fits = onWire(`a=${'ñ'.repeat(2000)}`);
        const past = onWire(`b=${'ñ'.repeat(2100)}`);

        await jarCookiePort(jar).store('https://a.test/', [fits, past]);

        expect((await jar.store.getAllCookies()).map((cookie) => cookie.key)).toEqual(['a']);
    });
});

describe('the text of a Cookie header', () => {
    it('reads each pair as UTF-8, and one that is not as it stands', () => {
        const header = [onWire('a=ñ😀'), onWire('b=ñ', 'latin1'), 'c=1'].join('; ');

        expect(cookieText(header)).toBe('a=ñ😀; b=ñ; c=1');
    });
});

describe('a Domain that names a public suffix', () => {
    it.each(['intranet', 'github.io', 'co.uk'])(
        'keeps the cookie of the host %s for that host alone',
        async (host) => {
            const port = jarCookiePort(new CookieJar());

            await port.store(`http://${host}/`, [`a=1; Domain=${host}`]);

            await expect(port.header(`http://${host}/`)).resolves.toBe('a=1');
            await expect(port.header(`http://sub.${host}/`)).resolves.toBeNull();
        },
    );

    it('refuses the cookie when the suffix is above the host', async () => {
        const port = jarCookiePort(new CookieJar());

        await port.store('https://x.github.io/', ['a=1; Domain=github.io']);

        await expect(port.header('https://x.github.io/')).resolves.toBeNull();
        expect(port.changed()).toBe(false);
    });

    it('leaves the Domain of a host that is no suffix, so its subdomains get the cookie', async () => {
        const port = jarCookiePort(new CookieJar());

        await port.store('https://example.com/', ['a=1; Domain=example.com']);

        await expect(port.header('https://www.example.com/')).resolves.toBe('a=1');
    });
});
