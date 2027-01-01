import { describe, expect, it } from 'vitest';

import {
    grpcContractRequestSchema,
    grpcContractResultSchema,
} from '../../src/grpc/grpc-contract-read.js';

const INPUT = {
    workspaceId: 'demo',
    itemPath: 'users/get',
    environmentId: null,
    request: { kind: 'grpc', name: 'get', url: 'localhost:50051' },
};

describe('the request of grpc:contract', () => {
    it('is the request of a send without the id of the send', () => {
        expect(grpcContractRequestSchema.safeParse(INPUT).success).toBe(true);
    });

    it('refuses the id of a send: reading a contract is not one', () => {
        const sent = { ...INPUT, sendId: '5b3c9b0e-6f0b-4b6a-9c1e-0c9c4f2d7a11' };

        expect(grpcContractRequestSchema.safeParse(sent).success).toBe(false);
    });

    it('answers the summary of the contract, its methods with what each takes', () => {
        const method = {
            path: 't.Echo/Unary',
            name: 'Unary',
            kind: 'unary',
            input: 't.Ping',
            comment: null,
            example: '{}',
        };
        const value = {
            services: [{ name: 't.Echo', comment: null, methods: [method] }],
            definitions: '{}',
            missing: [],
        };

        expect(grpcContractResultSchema.safeParse({ ok: true, value }).success).toBe(true);
    });
});
