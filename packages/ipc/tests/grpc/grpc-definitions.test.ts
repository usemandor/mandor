import { describe, expect, it } from 'vitest';

import {
    grpcDefinitionAddRequestSchema,
    grpcDefinitionAddResultSchema,
    grpcDefinitionRenameRequestSchema,
} from '../../src/grpc/grpc-definitions.js';
import { GRPC_CHANNELS } from '../../src/grpc/grpc-channels.js';

describe('the requests of the gRPC definitions', () => {
    it('takes where to read from and never a path', () => {
        const asked = { workspaceId: 'demo', from: 'folder' };

        expect(grpcDefinitionAddRequestSchema.parse({ ...asked, path: '/home/me' })).toEqual(asked);
        expect(grpcDefinitionAddRequestSchema.safeParse({ workspaceId: 'demo' }).success).toBe(
            false,
        );
    });

    it('refuses a blank name', () => {
        const renamed = { workspaceId: 'demo', id: 'echo', name: '   ' };

        expect(grpcDefinitionRenameRequestSchema.safeParse(renamed).success).toBe(false);
    });

    it('names every channel of gRPC under its own prefix', () => {
        const names = Object.values(GRPC_CHANNELS);

        expect(names.every((name) => name.startsWith('grpc:'))).toBe(true);
    });

    it('answers the entry kept, or null when nothing was chosen', () => {
        const kept = { ok: true, value: { id: 'echo', name: 't' } };

        expect(grpcDefinitionAddResultSchema.safeParse(kept).success).toBe(true);
        expect(grpcDefinitionAddResultSchema.safeParse({ ok: true, value: null }).success).toBe(
            true,
        );
    });
});
