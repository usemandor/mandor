import { connectionFieldsSchema } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { connectionUpdateRequestSchema } from '../../src/index.js';

/** The id is the file name, and nobody edits the other two from the window. */
const NOT_EDITED = new Set(['id', 'autoConnect', 'origin']);

describe('connection:update payload', () => {
    /** A field the contract does not name is stripped without a word, and never reaches the file. */
    it('carries every field of a connection the window edits', () => {
        const edited = Object.keys(connectionFieldsSchema.shape).filter(
            (field) => !NOT_EDITED.has(field),
        );
        const carried = Object.keys(connectionUpdateRequestSchema.shape.changes.shape);

        expect(carried.toSorted()).toEqual(edited.toSorted());
    });

    it('accepts a change set with a single field', () => {
        const parsed = connectionUpdateRequestSchema.parse({
            root: '/repos/demo',
            workspaceId: 'eventos',
            connectionId: 'gateway',
            changes: { name: 'Gateway nuevo' },
        });

        expect(parsed.changes).toEqual({ name: 'Gateway nuevo' });
    });

    it('accepts a change of transport', () => {
        expect(
            connectionUpdateRequestSchema.parse({
                workspaceId: 'eventos',
                connectionId: 'gateway',
                changes: { transport: 'socketio', url: 'http://localhost:3000' },
            }).changes,
        ).toEqual({ transport: 'socketio', url: 'http://localhost:3000' });
    });

    it('rejects a change the domain rejects, before any file is touched', () => {
        const result = connectionUpdateRequestSchema.safeParse({
            root: '/repos/demo',
            workspaceId: 'eventos',
            connectionId: 'gateway',
            changes: { url: 'ftp://nope' },
        });

        expect(result.success).toBe(false);
    });

    it('accepts selecting or inheriting an environment', () => {
        expect(
            connectionUpdateRequestSchema.parse({
                workspaceId: 'eventos',
                connectionId: 'gateway',
                changes: { environmentId: 'local' },
            }).changes,
        ).toEqual({ environmentId: 'local' });
        expect(
            connectionUpdateRequestSchema.parse({
                workspaceId: 'eventos',
                connectionId: 'gateway',
                changes: { environmentId: null },
            }).changes,
        ).toEqual({ environmentId: null });
    });

    it('accepts the scripts of the connection, and a null that clears them', () => {
        const scripts = { onMessage: { source: 'mandor.socket.send("pong");', enabled: false } };

        expect(
            connectionUpdateRequestSchema.parse({
                workspaceId: 'eventos',
                connectionId: 'gateway',
                changes: { scripts },
            }).changes,
        ).toEqual({ scripts });
        expect(
            connectionUpdateRequestSchema.parse({
                workspaceId: 'eventos',
                connectionId: 'gateway',
                changes: { scripts: null },
            }).changes,
        ).toEqual({ scripts: null });
    });
});
