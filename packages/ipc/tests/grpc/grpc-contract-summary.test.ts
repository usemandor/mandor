import { describe, expect, it } from 'vitest';

import { grpcContractSummarySchema } from '../../src/grpc/grpc-contract-summary.js';

const SUMMARY = {
    services: [
        {
            name: 'shop.Orders',
            comment: null,
            methods: [
                {
                    path: 'shop.Orders/Get',
                    name: 'Get',
                    kind: 'unary',
                    comment: null,
                    input: 'shop.Ask',
                    example: '{}',
                },
            ],
        },
    ],
    definitions: '{}',
    missing: [],
};

describe('what crosses to the window of a contract', () => {
    it('takes the services, the definitions and what the server did not describe', () => {
        expect(grpcContractSummarySchema.parse(SUMMARY)).toEqual(SUMMARY);
    });

    it('refuses anything else, so the contract itself stays in main', () => {
        expect(grpcContractSummarySchema.safeParse({ ...SUMMARY, root: {} }).success).toBe(false);
    });
});
