import { describe, expect, it } from 'vitest';

import { wsActivityPushSchema } from '../../src/ws/ws-activity.js';
import { wsGrpcFrameSchema } from '../../src/ws/ws-grpc-frame.js';

const END = {
    frame: 'end',
    callId: 'one',
    method: 't.Echo/Chat',
    status: { code: 5, name: 'NOT_FOUND', message: 'no', source: 'server' },
};

describe('a frame of a gRPC call', () => {
    it('keeps its call, its method and the status of the end', () => {
        expect(wsGrpcFrameSchema.parse(END)).toEqual(END);
    });

    it('reaches the window with the record that carries it', () => {
        const push = {
            connectionId: 'service',
            environmentId: null,
            records: [{ direction: 'in', data: '', at: 1, grpc: END }],
        };

        expect(wsActivityPushSchema.parse(push).records[0]?.grpc).toEqual(END);
    });

    it('is of a kind the timeline knows', () => {
        expect(wsGrpcFrameSchema.safeParse({ ...END, frame: 'next' }).success).toBe(false);
    });
});
