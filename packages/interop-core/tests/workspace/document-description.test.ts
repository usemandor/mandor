import { describe, expect, it } from 'vitest';

import { documentDescriptionOf } from '../../src/workspace/document-description.js';
import type { WorkspaceDoc } from '../../src/workspace/workspace-data.js';

function doc(title: string, body: string): WorkspaceDoc {
    return { name: `${title}.md`, title, text: `---\ntitle: ${title}\n---\n${body}`, body };
}

describe('what a document says of itself', () => {
    it('is what the workspace says, as it is written, when no doc goes with it', () => {
        expect(documentDescriptionOf({ description: '# Tienda\n', docs: [] })).toBe('# Tienda\n');
        expect(documentDescriptionOf({ docs: [] })).toBeUndefined();
    });

    it('is followed by each doc as a section, in the order they come, without its front matter', () => {
        const docs = [doc('Primeros pasos', 'Pide una clave.'), doc('Errores', '# Códigos')];

        expect(documentDescriptionOf({ description: 'Todo lo de la tienda.', docs })).toBe(
            'Todo lo de la tienda.\n\n# Primeros pasos\n\nPide una clave.\n\n# Errores\n\n## Códigos',
        );
        expect(documentDescriptionOf({ docs: docs.slice(1) })).toBe('# Errores\n\n## Códigos');
    });
});
