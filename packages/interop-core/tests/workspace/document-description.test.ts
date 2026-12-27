import { describe, expect, it } from 'vitest';

import {
    describedByItsCollection,
    documentDescriptionOf,
} from '../../src/workspace/document-description.js';
import type { WorkspaceData, WorkspaceDoc } from '../../src/workspace/workspace-data.js';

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

    it('ends what one of them leaves open, so it does not take the next', () => {
        const docs = [doc('Instalar', '```sh\nnpm i'), doc('Errores', '<!-- borrador')];

        expect(documentDescriptionOf({ description: '~~~\nhola', docs })).toBe(
            '~~~\nhola\n~~~\n\n# Instalar\n\n```sh\nnpm i\n```\n\n# Errores\n\n<!-- borrador',
        );
    });

    it('keeps the links and the footnotes of each apart', () => {
        const docs = [
            doc('Uno', 'Ver [a] y[^1].\n\n[^1]: nota'),
            doc('Dos', 'Y[^1].\n\n[^1]: otra'),
        ];
        const description = 'Lee [a].\n\n[a]: https://a.test';

        expect(documentDescriptionOf({ description, docs })).toBe(
            [
                'Lee [a](<https://a.test>).',
                '# Uno',
                'Ver [a] y[^1-1].',
                '[^1-1]: nota',
                '# Dos',
                'Y[^2-1].',
                '[^2-1]: otra',
            ].join('\n\n'),
        );
    });

    it('starts with the docs when the workspace says nothing', () => {
        expect(documentDescriptionOf({ description: ' \n', docs: [doc('Uno', '')] })).toBe('# Uno');
    });
});

function workspaceOf(names: string[], description?: string): WorkspaceData {
    const collections = names.map((name) => ({
        name,
        settings: { variables: [], headers: [], description: 'De la colección.' },
        folders: [],
        items: [],
    }));

    return {
        name: 'Tienda',
        ...(description === undefined ? {} : { description }),
        connections: [],
        environments: [],
        globals: [],
        docs: [],
        collections,
    };
}

describe('a workspace an imported document made', () => {
    it('is described by its one collection of its name, when it says nothing itself', () => {
        expect(describedByItsCollection(workspaceOf(['Tienda'])).description).toBe(
            'De la colección.',
        );
    });

    it('keeps what it says, and takes nothing from a collection that is not the whole of it', () => {
        const said = workspaceOf(['Tienda'], 'Lo propio.');
        const other = workspaceOf(['Pedidos']);
        const two = workspaceOf(['Tienda', 'Pedidos']);

        expect(describedByItsCollection(said).description).toBe('Lo propio.');
        expect(describedByItsCollection(other)).toBe(other);
        expect(describedByItsCollection(two)).toBe(two);
    });
});
