import { describe, expectTypeOf, it } from 'vitest';

import type { ActivityRecord } from '../../src/activity/activity-record.js';
import type { GrpcCallFrame, GrpcFrameKind, GrpcStatus } from '../../src/grpc/grpc-frame.js';

describe('what a gRPC connection says of one call (GrpcCallFrame)', () => {
    it('is what an entry of the timeline carries under `grpc`', () => {
        expectTypeOf<ActivityRecord['grpc']>().toEqualTypeOf<GrpcCallFrame | undefined>();
    });

    it('tells a call that ended from one nobody knows the end of', () => {
        expectTypeOf<'end' | 'lost'>().toExtend<GrpcFrameKind>();
    });

    it('says of a status whether the server or this side said it', () => {
        expectTypeOf<GrpcStatus['source']>().toEqualTypeOf<'server' | 'client'>();
    });
});
