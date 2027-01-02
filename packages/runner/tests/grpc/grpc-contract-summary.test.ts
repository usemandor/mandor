import { loadProtoContract } from '@mandor/grpc';
import { describe, expect, it } from 'vitest';

import { grpcContractSummary } from '../../src/grpc/grpc-contract-summary.js';
import { grpcMessageSchemas } from '../../src/grpc/grpc-message-schema.js';

const PROTO = `syntax = "proto3";
package shop;
import "google/protobuf/timestamp.proto";
import "google/protobuf/wrappers.proto";
enum Size { SMALL = 0; LARGE = 1; }
// One line of an order.
message Line { int64 unit_price = 1; Size size = 2; Line parent = 3; }
message Order {
  // Who asks for it.
  string customer_id = 1;
  repeated Line lines = 2;
  map<string, double> extras = 3;
  google.protobuf.Timestamp placed_at = 4;
  google.protobuf.Int32Value priority = 5;
  bytes note = 6;
}
service Orders { rpc Place(Order) returns (Order); }
`;

async function contract() {
    return loadProtoContract([{ path: 'shop.proto', text: PROTO }]);
}

describe('the summary of a contract', () => {
    it('lists each method with its path without the leading slash, its kind and an example', async () => {
        const summary = grpcContractSummary(await contract(), [
            { service: 'shop.Gone', reason: 'not served' },
            { service: 'shop.Closed', reason: 'permission denied', denied: true },
        ]);
        const method = summary.services[0]?.methods[0];

        expect(method).toMatchObject({
            path: 'shop.Orders/Place',
            name: 'Place',
            kind: 'unary',
            input: 'shop.Order',
        });
        expect(JSON.parse(method?.example ?? '')).toMatchObject({ customerId: '' });
        expect(summary.missing).toEqual(['shop.Gone', 'shop.Closed (permission denied)']);
    });

    it('writes a schema per message, once, following the ones it reaches', async () => {
        const defs = grpcMessageSchemas(await contract(), ['shop.Order']);

        expect(Object.keys(defs).sort()).toEqual(['shop.Line', 'shop.Order']);
        expect(defs['shop.Order']).toMatchObject({
            type: 'object',
            additionalProperties: false,
            patternProperties: { '^(customer_id|placed_at)$': {} },
            properties: {
                customerId: { type: 'string', description: 'Who asks for it.' },
                lines: { type: 'array', items: { $ref: '#/$defs/shop.Line' } },
                extras: { type: 'object', additionalProperties: { type: ['number', 'string'] } },
                placedAt: { type: 'string', format: 'date-time' },
                priority: { type: ['integer', 'string'] },
                note: { type: 'string' },
            },
        });
    });

    it('offers no other spelling for a message whose names are written one way', async () => {
        const plain = await loadProtoContract([
            {
                path: 'plain.proto',
                text: 'syntax = "proto3"; message Plain { string name = 1; }',
            },
        ]);
        const defs = grpcMessageSchemas(plain, ['Plain']);

        expect(defs['Plain']).not.toHaveProperty('patternProperties');
    });

    it('asks for the fields a message requires', async () => {
        const strict = await loadProtoContract([
            {
                path: 'strict.proto',
                text: 'syntax = "proto2"; message Strict { required string id = 1; optional string note = 2; }',
            },
        ]);
        const defs = grpcMessageSchemas(strict, ['Strict']);

        expect(defs['Strict']).toMatchObject({ required: ['id'] });
    });

    it('takes an enum by name or number, and a wide integer as text too', async () => {
        const defs = grpcMessageSchemas(await contract(), ['shop.Line']);

        expect(defs['shop.Line']).toMatchObject({
            description: 'One line of an order.',
            properties: {
                unitPrice: { type: ['integer', 'string'] },
                size: {
                    anyOf: [{ type: 'string', enum: ['SMALL', 'LARGE'] }, { type: 'integer' }],
                },
                parent: { $ref: '#/$defs/shop.Line' },
            },
        });
    });
});
