import type { GrpcDefinitionEntry } from '@mandor/schema';
import { describe, expectTypeOf, it } from 'vitest';

import type { GrpcArea } from '../../src/grpc/grpc-area.js';
import type { GrpcContractSummary, Result } from '../../src/index.js';

describe('the gRPC area', () => {
    it('answers an added definition, or nothing when nothing was chosen', () => {
        expectTypeOf<GrpcArea['addDefinition']>().returns.resolves.toEqualTypeOf<
            Result<GrpcDefinitionEntry | null>
        >();
    });

    it('answers the contract of a request as its summary', () => {
        expectTypeOf<GrpcArea['contract']>().returns.resolves.toEqualTypeOf<
            Result<GrpcContractSummary>
        >();
    });
});
