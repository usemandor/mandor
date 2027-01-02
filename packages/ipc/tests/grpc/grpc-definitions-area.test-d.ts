import type { GrpcDefinitionEntry } from '@mandor/schema';
import { describe, expectTypeOf, it } from 'vitest';

import type { GrpcArea } from '../../src/grpc/grpc-area.js';
import type { GrpcDefinitionsArea } from '../../src/grpc/grpc-definitions-area.js';
import type { Result } from '../../src/index.js';

describe('the area of the definitions a workspace keeps', () => {
    it('is part of the gRPC area both apps mount', () => {
        expectTypeOf<GrpcArea>().toExtend<GrpcDefinitionsArea>();
    });

    it('lists them, and answers an added one or nothing when nothing was chosen', () => {
        expectTypeOf<GrpcDefinitionsArea['definitions']>().returns.resolves.toEqualTypeOf<
            Result<GrpcDefinitionEntry[]>
        >();
        expectTypeOf<GrpcDefinitionsArea['addDefinition']>().returns.resolves.toEqualTypeOf<
            Result<GrpcDefinitionEntry | null>
        >();
    });
});
