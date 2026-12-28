import { describe, expect, it } from 'vitest';

import { UsageError } from '../../../src/cli/usage-error.js';
import { curlCommand, readCurl } from '../../../src/send/curl-command.js';
import { curlItem } from '../../../src/send/curl-item.js';
import { invalidText, noticeText } from '../../../src/send/curl-notes.js';

function noStdin(): Promise<string> {
    return Promise.reject(new Error('This test hands no stdin.'));
}

describe('the curl of mandor send', () => {
    it('takes a url, a text to split and the words of a shell', async () => {
        const url = 'https://api.example.com/health';

        await expect(curlCommand([url], noStdin)).resolves.toEqual([url]);
        await expect(curlCommand([`curl -X POST ${url}`], noStdin)).resolves.toBe(
            `curl -X POST ${url}`,
        );
        await expect(curlCommand([`-X POST ${url}`], noStdin)).resolves.toBe(`curl -X POST ${url}`);
        await expect(curlCommand(['-X', 'POST', url], noStdin)).resolves.toEqual([
            '-X',
            'POST',
            url,
        ]);
        await expect(curlCommand(['-'], () => Promise.resolve(url))).resolves.toBe(`curl ${url}`);
    });

    it('does not split again a word the shell already split', () => {
        const read = readCurl(['-H', 'X-Name: two words', 'https://api.example.com']);

        expect(read.request.headers).toEqual([
            { key: 'X-Name', value: 'two words', enabled: true },
        ]);
    });

    it('refuses a command it cannot read, saying why', () => {
        expect(() => readCurl(['-X'])).toThrow(UsageError);
        expect(() => readCurl('curl -s')).toThrow(/no url/u);
    });

    it('names in its sentences what the command said, and why it is not sent', () => {
        expect(noticeText({ code: 'unknownOption', subject: '--bogus' })).toContain('--bogus');
        expect(noticeText({ code: 'comment' })).toContain('#');
        expect(invalidText('missingArgument', '-X')).toContain('-X');
    });

    it('is sent as a request with the rows of its path and what curl implies', () => {
        const { request } = readCurl(['-L', 'https://api.example.com/orders/:id']);
        const item = curlItem(request);

        expect(item).toMatchObject({ kind: 'request', method: 'GET', url: request.url });
        expect(item.pathParams.map((row) => row.key)).toEqual(['id']);
        expect(item.settings).toMatchObject(request.settings);
    });
});
