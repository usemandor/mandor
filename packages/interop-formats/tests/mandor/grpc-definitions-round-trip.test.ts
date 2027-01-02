import { documentYamlOf, fingerprintOf } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { parseMandorDocument } from '../../src/mandor/document/parse-mandor-document.js';
import { documentsOf } from '../../src/mandor/export/documents-of.js';
import { workspaceResourcesOf } from '../../src/mandor/import/workspace-resources.js';
import { SYNC_WORKSPACE } from './support/sample-workspace.js';

const FILES = [{ path: 'shop/v1/orders.proto', text: 'syntax = "proto3";\r\npackage shop.v1;\n' }];
const ORDERS = { id: 'orders', name: 'shop.v1', files: FILES };

function textWith(grpcDefinitions: typeof SYNC_WORKSPACE.grpcDefinitions): string {
    const documents = documentsOf({ ...SYNC_WORKSPACE, grpcDefinitions }, 'sync');

    return documentYamlOf(documents[0]?.document);
}

describe('the gRPC definitions of a Mandor bundle', () => {
    it('leave with their texts byte for byte, and without the import that wrote them', () => {
        const origin = { kind: 'mandor' as const, sourceId: 'elsewhere', fingerprint: 'f' };
        const text = textWith([{ ...ORDERS, origin }]);

        expect(parseMandorDocument(text, 'sync').grpcDefinitions).toEqual([ORDERS]);
        expect(text).not.toContain('elsewhere');
    });

    it('write no key for a workspace that keeps none', () => {
        expect(textWith([])).not.toContain('grpcDefinitions');
        expect(textWith(undefined)).not.toContain('grpcDefinitions');
    });

    it('come back under the id they left with, claimed by this import', () => {
        const bundle = parseMandorDocument(textWith([ORDERS]), 'sync');
        const definition = workspaceResourcesOf(bundle, 'Shop').at(-1);

        expect(definition).toEqual({
            place: 'grpc-definition',
            itemKind: null,
            route: 'orders',
            name: 'shop.v1',
            fields: { name: 'shop.v1', files: FILES },
            origin: {
                kind: 'mandor',
                sourceId: 'Shop',
                fingerprint: fingerprintOf({ name: 'shop.v1', files: FILES }),
            },
            degradations: [],
        });
    });
});
