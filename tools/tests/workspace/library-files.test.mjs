import { pathToFileURL } from 'node:url';

import { afterEach, describe, expect, it, vi } from 'vitest';
import * as yamlOfTheTests from 'yaml';

import { libraryFiles } from '../../workspace/library-files.mjs';

/** The library a program gets when its code imports `name`. */
function libraryOf(name) {
    const { replacement } = libraryFiles.find(({ find }) => find.test(name));

    return import(pathToFileURL(replacement).href);
}

afterEach(() => {
    vi.restoreAllMocks();
});

describe('the files of the libraries the programs of node carry (libraryFiles)', () => {
    /**
     * The Bruno library requires `ohm-js`, whose file for bundlers holds a `default` alone: from
     * there `grammar` is missing and every Bruno document fails, in the built program only.
     */
    it('gives the grammar library of Bruno with its functions', async () => {
        const { grammar } = await libraryOf('ohm-js');

        expect(grammar('Greeting { Exp = "hi" }').match('hi').succeeded()).toBe(true);
    });

    /** Each word of a document asked the system for a variable: a quarter of a big import. */
    it('reads YAML without asking the environment for anything', async () => {
        const { parse } = await libraryOf('yaml');
        const asked = [];
        const environment = new Proxy(process.env, {
            get: (variables, name) => {
                asked.push(name);

                return variables[name];
            },
        });

        vi.spyOn(process, 'env', 'get').mockReturnValue(environment);

        expect(parse('name: Orders\ntags: [paid, sent]\n')).toEqual({
            name: 'Orders',
            tags: ['paid', 'sent'],
        });
        expect(asked).toEqual([]);
    });

    it('is what the tests read YAML with, so they prove the one the programs carry', async () => {
        const { parse } = await libraryOf('yaml');

        expect(yamlOfTheTests.parse).toBe(parse);
    });

    /** Node's own `punycode` warns every person who exports: the program must not ask for it. */
    it('gives the punycode package in place of the module node deprecated', async () => {
        const { default: punycode } = await libraryOf('punycode');

        expect(punycode.toASCII('mañana.example')).toBe('xn--maana-pta.example');
    });

    it('leaves the other names of a library to its manifest', () => {
        expect(libraryFiles.filter(({ find }) => find.test('yaml/util'))).toEqual([]);
    });
});
