import { describe, expect, it } from 'vitest';

import { readableBracedPath, readableColonPath } from '../../src/import/readable-path-names.js';

describe('readableColonPath', () => {
    it.each([
        ['a dot', 'http://h/:file.json', 'file.json', 'file_json'],
        ['a space', 'h/:a b/x?q=:a b', 'a b', 'a_b'],
        ['a digit first', '{{base}}/:1', '1', '_1'],
    ])('renames a segment named whole with %s', (_case, url, name, renamed) => {
        const read = readableColonPath(url, [name]);

        expect(read.url).toBe(url.replace(`:${name}`, `:${renamed}`));
        expect(read.named(name)).toBe(renamed);
    });

    it.each([
        ['a name a param reads', 'h/:id', 'id'],
        ['a name the segment only starts with', 'h/:name.json', 'name'],
        ['a segment no row names', 'h/:user.id', 'user'],
        ['the host and port', 'http://h:80/a', '80'],
    ])('leaves %s as written', (_case, url, name) => {
        const read = readableColonPath(url, [name]);

        expect(read.url).toBe(url);
        expect(read.named(name)).toBe(name);
    });

    it('gives no name a row or a param of the url already has', () => {
        const read = readableColonPath('h/:a.b/:a_b/:a_b_2', ['a.b']);

        expect(read.url).toBe('h/:a_b_3/:a_b/:a_b_2');
    });
});

describe('readableBracedPath', () => {
    it('renames each name a segment that opens with a brace cannot read, all its uses alike', () => {
        const read = readableBracedPath('/{user.id}.json/{a b},{c}/x/{user.id}', [
            'user.id',
            'a b',
            'c',
        ]);

        expect(read.url).toBe('/{user_id}.json/{a_b},{c}/x/{user_id}');
        expect(read.named('c')).toBe('c');
    });

    it('leaves a name written inside a segment, which is a variable there', () => {
        const read = readableBracedPath('/file-{user.id}', ['user.id']);

        expect(read.url).toBe('/file-{user.id}');
        expect(read.named('user.id')).toBe('user.id');
    });
});
