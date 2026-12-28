import { describe, expect, it } from 'vitest';

import { modelResourceOf } from '../../src/resource/model-resource.js';

const FROM = { kind: 'openapi', sourceId: 'shop' } as const;

describe('the resource a model is imported as', () => {
    it('is filed by its name, in the folders it comes with', () => {
        const model = { name: 'Pet', schema: '{}', description: 'A pet', folder: ['Sales'] };
        const resource = modelResourceOf(model, FROM);

        expect(resource).toMatchObject({ place: 'model', route: 'Pet', name: 'Pet' });
        expect(resource.fields).toEqual({ schema: '{}', description: 'A pet', folder: ['Sales'] });
    });

    it('is told by what it says, not by where it is filed', () => {
        const filed = modelResourceOf({ name: 'Pet', schema: '{}', folder: ['Sales'] }, FROM);
        const loose = modelResourceOf({ name: 'Pet', schema: '{}' }, FROM);
        const other = modelResourceOf({ name: 'Pet', schema: 'true' }, FROM);

        expect(filed.origin.fingerprint).toBe(loose.origin.fingerprint);
        expect(other.origin.fingerprint).not.toBe(loose.origin.fingerprint);
    });
});
