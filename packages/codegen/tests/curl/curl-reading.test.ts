import { describe, expect, it } from 'vitest';

import { curlReadingOf } from '../../src/curl/curl-request-of.js';

/** The request a reading parsed, which every case here has. */
function read(command: string | string[], contents?: ReadonlyMap<string, string>) {
    const reading = curlReadingOf(command, contents);

    if (reading.parsed.kind !== 'parsed') {
        throw new Error(reading.parsed.reason);
    }

    return { ...reading.parsed, files: reading.files };
}

describe('words a shell already split', () => {
    it('are not split nor expanded again', () => {
        const { request } = read(['-H', 'X-Note: two words', 'https://api.test/a?q=$HOME']);

        expect(request.headers).toContainEqual({
            key: 'X-Note',
            value: 'two words',
            enabled: true,
        });
        expect(request.query).toEqual([{ key: 'q', value: '$HOME', enabled: true }]);
    });

    it('may start with the word curl', () => {
        expect(read(['curl', 'https://api.test']).request.url).toBe('https://api.test');
        expect(read(['https://api.test']).request.url).toBe('https://api.test');
    });

    it('say when they name no address', () => {
        expect(curlReadingOf(['-s']).parsed).toEqual({ kind: 'invalid', reason: 'noUrl' });
    });
});

describe('the files a command names', () => {
    it('are listed with the field each is of', () => {
        const { files } = read(['https://api.test', '-F', 'photo=@/tmp/a.png', '-F', 'n=<b.txt']);

        expect(files).toEqual([
            { field: 'photo', path: '/tmp/a.png', as: 'bytes' },
            { field: 'n', path: 'b.txt', as: 'text' },
        ]);
    });

    it('go as they are when one file is the whole body, but -d reads its text', () => {
        const binary = read(['https://api.test', '--data-binary', '@a.bin']);
        const data = read(['https://api.test', '-d', '@a.txt']);

        expect(binary.files).toEqual([{ field: null, path: 'a.bin', as: 'bytes' }]);
        expect(data.files).toEqual([{ field: null, path: 'a.txt', as: 'text' }]);
    });

    it('are read as text when they are joined to other data or moved to the query', () => {
        const mixed = read(['https://api.test', '-d', 'a=1', '--data-binary', '@b']);
        const query = read(['https://api.test', '-G', '--data-binary', '@b']);

        expect(mixed.files).toEqual([{ field: null, path: 'b', as: 'text' }]);
        expect(query.files).toEqual([{ field: null, path: 'b', as: 'text' }]);
    });

    it('take the place of -d without their line breaks, as curl sends them', () => {
        const contents = new Map([['a.txt', 'a=1\r\n&b=2\n']]);
        const { request, notices } = read(['https://api.test', '-d', '@a.txt'], contents);

        expect(request.body).toEqual({
            type: 'urlencoded',
            fields: [
                { key: 'a', value: '1', enabled: true },
                { key: 'b', value: '2', enabled: true },
            ],
        });
        expect(notices).toEqual([]);
    });

    it('keep their line breaks with --data-binary and --json', () => {
        const contents = new Map([['a.json', '{\n"a": 1\n}']]);
        const { request } = read(['https://api.test', '--json', '@a.json'], contents);

        expect(request.body).toEqual({ type: 'json', content: '{\n"a": 1\n}' });
    });

    it('are encoded after the name of --data-urlencode', () => {
        const contents = new Map([['note', 'a b']]);
        const { request } = read(['https://api.test', '--data-urlencode', 'q@note'], contents);

        expect(request.body).toEqual({
            type: 'urlencoded',
            fields: [{ key: 'q', value: 'a b', enabled: true }],
        });
    });

    it('fill the field of -F with `<`', () => {
        const contents = new Map([['b.txt', 'hello']]);
        const { request, notices } = read(['https://api.test', '-F', 'n=<b.txt'], contents);

        expect(request.body).toEqual({
            type: 'form',
            fields: [{ key: 'n', value: 'hello', enabled: true, kind: 'text' }],
        });
        expect(notices).toEqual([]);
    });
});

describe('the options a saved request has no use for', () => {
    function unheeded(command: string) {
        return curlReadingOf(command).unheeded.map(({ name, flag, value }) => [name, flag, value]);
    }

    it('are listed for a send when they change it or what comes back of it', () => {
        const command = 'curl https://api.test -o x.json --retry 3 -iOf --write-out=%{http_code}';

        expect(unheeded(command)).toEqual([
            ['output', '-o', 'x.json'],
            ['retry', '--retry', '3'],
            ['include', '-i', null],
            ['remote-name', '-O', null],
            ['fail', '-f', null],
            ['write-out', '--write-out', '%{http_code}'],
        ]);
    });

    it('leave out the ones with no effect here, and an import says none of them', () => {
        const quiet = 'curl https://api.test -sSv -# --compressed -g --http2 --no-progress-meter';

        expect(unheeded(quiet)).toEqual([]);
        expect(read('curl https://api.test -s -o x.json --retry 3').notices).toEqual([]);
    });
});
