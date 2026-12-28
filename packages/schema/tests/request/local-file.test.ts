import { describe, expect, it } from 'vitest';

import { localFileSchema } from '../../src/request/local-file.js';
import { requestBodySchema } from '../../src/request/request-item-schema.js';

const LOCAL = { id: 'f1' };

describe('a file field in a body', () => {
    it('keeps only an id: neither the name of a file nor where it is travels with a request', () => {
        const written = { ...LOCAL, name: 'tea.png', path: '/home/me/tea.png' };

        expect(localFileSchema.parse(written)).toEqual(LOCAL);
        expect(localFileSchema.safeParse({ id: '' }).success).toBe(false);
        expect(localFileSchema.safeParse({}).success).toBe(false);
    });

    it('is kept by a field of a form and by a binary body', () => {
        const form = {
            type: 'form',
            fields: [{ key: 'photo', value: '', enabled: true, kind: 'file', local: LOCAL }],
        };
        const binary = { type: 'binary', file: '', local: LOCAL };

        expect(requestBodySchema.parse(form)).toEqual(form);
        expect(requestBodySchema.parse(binary)).toEqual(binary);
    });

    it('lets a binary body name no file yet, and never a path outside', () => {
        expect(requestBodySchema.safeParse({ type: 'binary', file: '' }).success).toBe(true);
        expect(requestBodySchema.safeParse({ type: 'binary', file: '/etc/hosts' }).success).toBe(
            false,
        );
    });

    /** `file` is what an older release wrote: a body that only says the choice is complete. */
    it('reads a binary body that writes no file at all as one naming none', () => {
        expect(requestBodySchema.parse({ type: 'binary', local: LOCAL })).toEqual({
            type: 'binary',
            file: '',
            local: LOCAL,
        });
    });
});
