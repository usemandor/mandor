import { describe, expect, it } from 'vitest';

import { ContractError } from '../../src/contract/contract-error.js';
import type { ContractFile } from '../../src/contract/contract-file.js';
import { loadProtoContract } from '../../src/contract/load-proto-contract.js';

const SHOP: ContractFile = {
    path: 'api/shop/shop.proto',
    text: `
syntax = "proto3";
package shop.v1;

import "shop/item.proto";
import "google/protobuf/empty.proto";

// Everything about the shop.
service Shop {
  // One item, by its id.
  rpc Get(GetRequest) returns (shop.v1.Item);
  rpc Watch(google.protobuf.Empty) returns (stream Item);
  rpc Upload(stream Item) returns (google.protobuf.Empty);
  rpc Chat(stream Item) returns (stream Item);
}

message GetRequest { string id = 1; }
`,
};

const ITEM: ContractFile = {
    path: 'api\\shop\\item.proto',
    text: 'syntax = "proto3";\npackage shop.v1;\nmessage Item { string id = 1; }',
};

async function failureOf(...files: ContractFile[]): Promise<ContractError> {
    const failure = await loadProtoContract(files).then(
        () => undefined,
        (error: unknown) => error,
    );

    expect(failure).toBeInstanceOf(ContractError);

    return failure as ContractError;
}

describe('reading a contract from .proto texts', () => {
    it('lists the services with their methods, kinds, paths and comments', async () => {
        const contract = await loadProtoContract([SHOP, ITEM]);

        expect(contract.services).toEqual([
            {
                name: 'shop.v1.Shop',
                comment: 'Everything about the shop.',
                methods: [
                    {
                        name: 'Get',
                        path: '/shop.v1.Shop/Get',
                        kind: 'unary',
                        input: 'shop.v1.GetRequest',
                        output: 'shop.v1.Item',
                        comment: 'One item, by its id.',
                    },
                    expect.objectContaining({ kind: 'server', input: 'google.protobuf.Empty' }),
                    expect.objectContaining({ kind: 'client', comment: null }),
                    expect.objectContaining({ kind: 'bidi' }),
                ],
            },
        ]);
    });

    it('names the file and the line of an import nobody gave', async () => {
        const failure = await failureOf(SHOP);

        expect(failure.message).toBe(
            'api/shop/shop.proto, line 5: import "shop/item.proto" is missing',
        );
        expect(failure).toMatchObject({ file: 'api/shop/shop.proto', line: 5 });
    });

    it('names the file and the line of a syntax error', async () => {
        const text = 'syntax = "proto3";\nmessage B {\n  int32 x = 1\n}';
        const failure = await failureOf({ path: 'b.proto', text });

        expect(failure.message).toBe("b.proto, line 4: illegal token '}', ';' expected");
    });

    it('names the file of an error the parser gives no line for', async () => {
        const text = 'syntax = "proto3";\nmessage A {}\nmessage A {}';
        const failure = await failureOf({ path: 'a.proto', text });

        expect(failure.file).toBe('a.proto');
        expect(failure.line).toBeUndefined();
    });

    it('names where a type that does not exist is used', async () => {
        const text = 'syntax = "proto3";\nmessage A {\n  Nothing x = 1;\n}';
        const failure = await failureOf({ path: 'a.proto', text });

        expect(failure).toMatchObject({ file: 'a.proto', line: 3 });
        expect(failure.message).toContain('Nothing');
    });

    it('brings the google types, custom options included', async () => {
        const text = `
syntax = "proto3";
import "google/protobuf/descriptor.proto";
import "google/protobuf/api.proto";
import weak "google/protobuf/timestamp.proto";
extend google.protobuf.FieldOptions { string unit = 50000; }
message A {
  string weight = 1 [(unit) = "kg"];
  google.protobuf.Api api = 2;
  google.protobuf.Timestamp at = 3;
}
`;
        const contract = await loadProtoContract([{ path: 'a.proto', text }]);

        expect(contract.describeMessage('A').fields.map((field) => field.type)).toEqual([
            'string',
            'google.protobuf.Api',
            'google.protobuf.Timestamp',
        ]);
    });

    it('prefers a google file the person brought over the built-in one', async () => {
        const own = {
            path: 'vendor/google/protobuf/empty.proto',
            text: 'syntax = "proto3";\npackage google.protobuf;\nmessage Empty { string a = 1; }',
        };
        const main = {
            path: 'a.proto',
            text: 'syntax = "proto3";\nimport "google/protobuf/empty.proto";',
        };
        const contract = await loadProtoContract([main, own]);

        expect(contract.describeMessage('google.protobuf.Empty').fields).toHaveLength(1);
    });

    it('reads proto2 and editions', async () => {
        const two = { path: 'two.proto', text: 'message Two { required int32 a = 1; }' };
        const editions = {
            path: 'three.proto',
            text: 'edition = "2023";\nmessage Three { int32 a = 1; }',
        };
        const contract = await loadProtoContract([two, editions]);

        expect(contract.describeMessage('Two').fields[0]?.required).toBe(true);
        expect(contract.describeMessage('Three').fields[0]?.presence).toBe(true);
    });
});
