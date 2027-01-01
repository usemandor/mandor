import { itemLeaf } from '@mandor/collections';
import { TransportGrpcIcon } from '@mandor/icons';
import { GRPC_REQUEST_ITEM_KIND } from '@mandor/schema';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { GrpcItemKind } from '../../../../src/renderer/features/requests/GrpcItemKind.js';
import { AppProviders } from '../../support/app-providers.js';

afterEach(() => {
    cleanup();
});

describe('the gRPC request in the collection (GrpcItemKind)', () => {
    it('gives the kind the glyph of gRPC and its own way to be created', () => {
        render(<GrpcItemKind />, { wrapper: AppProviders });

        expect(itemLeaf(GRPC_REQUEST_ITEM_KIND)?.component).toBe(TransportGrpcIcon);
        expect(itemLeaf(GRPC_REQUEST_ITEM_KIND)?.newLabel).toBe('requests:grpcRequest');
        expect(itemLeaf(GRPC_REQUEST_ITEM_KIND)?.transport).toBe('grpc');
    });
});
