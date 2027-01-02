import { describe, expectTypeOf, it } from 'vitest';

import type { GrpcDialSettings } from '../../src/grpc/grpc-settings.js';
import type { OpenConnectionRequest } from '../../src/manager/connection-requests.js';

describe('what only a gRPC connection is opened with (GrpcDialSettings)', () => {
    it('travels under `grpc` in the request that opens it', () => {
        expectTypeOf<OpenConnectionRequest['grpc']>().toEqualTypeOf<GrpcDialSettings | undefined>();
    });

    it('holds the time a call may take as milliseconds, or none', () => {
        expectTypeOf<GrpcDialSettings['deadlineMs']>().toEqualTypeOf<number | undefined>();
    });
});
