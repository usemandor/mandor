import { describe, expect, it } from 'vitest';

import { fieldsOver } from '../../src/connection/fields-over.js';

describe('fieldsOver', () => {
    const fallback = { host: 'default', port: 1 };

    it('takes what was saved over the default, field by field', () => {
        expect(fieldsOver(fallback, fallback)).toEqual(fallback);
        expect(fieldsOver({ port: 2 }, fallback)).toEqual({ host: 'default', port: 2 });
        expect(fieldsOver(undefined, fallback)).toEqual(fallback);
    });

    it('lets fall an empty field and one the group no longer has', () => {
        const saved = { host: null, gone: true } as { host?: string | null; gone?: boolean };

        expect(fieldsOver<Record<string, unknown>>(saved, fallback)).toEqual(fallback);
    });
});
