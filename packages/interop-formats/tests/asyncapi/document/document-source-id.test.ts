import { describe, expect, it } from 'vitest';

import { documentSourceId } from '../../../src/asyncapi/document/document-source-id.js';

describe('documentSourceId', () => {
    it('is the id the document gives its service, whatever it is called now', () => {
        const id = 'urn:example:pasarela';

        expect(documentSourceId(id, 'Pasarela')).toBe(id);
        expect(documentSourceId(id, 'Otra')).toBe(id);
    });

    it('is the title of a document with no id, without case or margins', () => {
        const byTitle = documentSourceId(undefined, 'Pasarela');

        expect(byTitle).toMatch(/^[0-9a-f]{64}$/u);
        expect(documentSourceId('', '  PASARELA ')).toBe(byTitle);
        expect(documentSourceId(undefined, 'Otra')).not.toBe(byTitle);
    });
});
