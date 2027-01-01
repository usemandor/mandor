import { afterEach, describe, expect, it, vi } from 'vitest';

import { editedUrl } from '../../../../src/renderer/features/requests/lib/edited-url.js';
import { grpcPlaceOf } from '../../../../src/renderer/features/requests/lib/grpc-place.js';
import { requestsStore } from '../../../../src/renderer/features/requests/requests-store.js';
import { GRPC_RESOURCE, grpcRequest } from '../../support/grpc-fixtures.js';

afterEach(() => {
    requestsStore.getState().reset();
    vi.restoreAllMocks();
});

describe('where a gRPC contract is read from (grpc-place)', () => {
    it('is the definition when there is one, whatever the server', () => {
        expect(grpcPlaceOf(grpcRequest(), 'local', 'dev')).toBe(
            grpcPlaceOf({ ...grpcRequest(), url: 'other:1' }, 'local', null),
        );
    });

    it('is the server, its environment and its authority with no definition', () => {
        const asked = grpcRequest({ definition: undefined });
        const place = grpcPlaceOf(asked, 'local', 'dev');

        expect(grpcPlaceOf(asked, 'local', 'prod')).not.toBe(place);
        expect(grpcPlaceOf({ ...asked, url: 'other:1' }, 'local', 'dev')).not.toBe(place);
        expect(
            grpcPlaceOf(
                grpcRequest({ authority: 'api.shop', definition: undefined }),
                'local',
                'dev',
            ),
        ).not.toBe(place);
    });
});

describe('a line typed in the url bar (edited-url)', () => {
    it('keeps a gRPC address whole, and parts the query of the others', () => {
        const line = 'localhost:50051?x=1';

        expect(editedUrl(GRPC_RESOURCE, grpcRequest(), line)).toEqual({ url: line });
        expect(
            editedUrl(GRPC_RESOURCE, { ...grpcRequest(), kind: 'request' } as never, line),
        ).toMatchObject({ query: [{ key: 'x', value: '1' }], url: 'localhost:50051' });
    });
});
