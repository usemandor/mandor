import { describe, expect, it } from 'vitest';

import { apiRootsIn } from '../../../src/dialects/crypto/api-roots.js';
import { programOf } from './support.js';

function rootsOf(source: string): string[] {
    const { roots } = apiRootsIn(programOf(source), source);

    return roots.map(({ api, node }) => `${api} ${source.slice(node.start, node.end)}`);
}

describe('apiRootsIn', () => {
    it('finds CryptoJS and the crypto of Node, by their names and by what requires them', () => {
        expect(rootsOf('CryptoJS.MD5("a"); crypto.createHash("md5");')).toEqual([
            'cryptojs CryptoJS',
            'node crypto',
        ]);
        expect(rootsOf('const C = require("crypto-js"); C.MD5("a");')).toEqual(['cryptojs C']);
        expect(rootsOf('require("crypto").createHmac("sha1", "k");')).toEqual([
            'node require("crypto")',
        ]);
    });

    it('leaves a name the script declares and what the web has', () => {
        expect(rootsOf('const CryptoJS = mine(); CryptoJS.MD5("a");')).toEqual([]);
        expect(rootsOf('function require() {} require("crypto").x;')).toEqual([]);
        expect(rootsOf('crypto.randomUUID(); crypto.subtle.digest("SHA-1", d);')).toEqual([]);
    });

    it('gives a require alone in its statement as one to take out, with its line', () => {
        const source = 'const C = require("crypto-js");\nC.MD5("a");';

        expect(apiRootsIn(programOf(source), source).requirements).toEqual([
            { api: 'cryptojs', cut: { from: 0, to: 32 }, statement: { from: 0, to: 31 } },
        ]);
    });
});
