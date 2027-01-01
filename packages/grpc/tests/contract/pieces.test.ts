import { Root } from 'protobufjs';
import { describe, expect, it } from 'vitest';

import { addAbsent } from '../../src/contract/add-absent.js';
import { createContract } from '../../src/contract/create-contract.js';
import { describeMessage } from '../../src/contract/describe-message.js';
import { exampleInputOf } from '../../src/contract/example-input-of.js';
import { listServices } from '../../src/contract/list-services.js';
import { parseFiles } from '../../src/contract/parse-files.js';
import { wordsOfThrown } from '../../src/words-of-thrown.js';

const FILE = {
    path: 'a.proto',
    text: `syntax = "proto3";
package a.b;
message M { int32 n = 1; }
service S {
  rpc U(M) returns (M);
  rpc C(stream M) returns (M);
}`,
};

describe('parseFiles and listServices', () => {
    it('finds the services wherever their package puts them', () => {
        expect(listServices(parseFiles([FILE]))).toMatchObject([
            {
                name: 'a.b.S',
                methods: [
                    { path: '/a.b.S/U', kind: 'unary', input: 'a.b.M' },
                    { path: '/a.b.S/C', kind: 'client' },
                ],
            },
        ]);
    });
});

describe('a name that cannot be resolved', () => {
    it('is reported even when no line writes it whole', () => {
        const text = 'syntax = "proto3"; message M { a . Nope x = 1; }';

        expect(() => parseFiles([{ path: 'n.proto', text }])).toThrow('a.Nope');
    });

    it('lets the copy a person brought satisfy what a built-in file imports', () => {
        const any = 'syntax = "proto3"; package google.protobuf; message Any { string mine = 1; }';
        const own = { path: 'google/protobuf/any.proto', text: any };
        const uses = 'syntax = "proto3"; import "google/rpc/status.proto";';
        const root = parseFiles([own, { path: 'u.proto', text: uses }]);

        expect(root.lookupType('google.protobuf.Any').fields).toHaveProperty('mine');
    });
});

describe('createContract', () => {
    it('answers over the root it is given', () => {
        const contract = createContract(parseFiles([FILE]));

        expect(contract.exampleInputOf('a.b.M')).toEqual({ n: 0 });
        expect(contract.describeMessage('a.b.M').fields).toHaveLength(1);
    });
});

describe('describeMessage and exampleInputOf', () => {
    const type = parseFiles([FILE]).lookupType('a.b.M');

    it('says each field and starts an input from its empty value', () => {
        expect(describeMessage(type)).toMatchObject({
            name: 'a.b.M',
            fields: [{ name: 'n', type: 'int32', presence: false, oneof: null }],
        });
        expect(exampleInputOf(type)).toEqual({ n: 0 });
    });
});

describe('addAbsent', () => {
    it('adds what is missing, level by level, without repeating a type', () => {
        const root = new Root();
        const message = { fields: { n: { type: 'int32', id: 1 } } };

        addAbsent(root, { p: { nested: { M: message } } });
        addAbsent(root, { p: { nested: { M: message, N: message } } });
        addAbsent(root);

        expect(root.lookupType('p.M').fieldsArray).toHaveLength(1);
        expect(root.lookupType('p.N').name).toBe('N');
    });
});

describe('wordsOfThrown', () => {
    it('is the words of whatever was thrown', () => {
        expect(wordsOfThrown(new Error('a'))).toBe('a');
        expect(wordsOfThrown(2)).toBe('2');
    });
});
