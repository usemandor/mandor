import type { DocumentReaders } from '../../../src/import/document-readers.js';
import type { DocumentRead, DocumentSource } from '../../../src/import/serve-document-reads.js';

/** How a test answers the read of a document, told by the name of its first file. */
export type StubAnswer = (
    name: string,
    signal: AbortSignal,
) => DocumentRead | Promise<DocumentRead>;

export function nameOfSource(source: DocumentSource): string {
    return 'text' in source ? source.name : (source.files[0]?.path ?? '');
}

/** Readers that answer at once with what the test says, and start no thread. */
export function stubReaders(answer: StubAnswer): DocumentReaders {
    return {
        read: async (source, _scope, signal) => answer(nameOfSource(source), signal),
        close: () => Promise.resolve(),
    };
}

/** A read of a document that brings nothing, under the fixture format. */
export function readNamed(name: string): DocumentRead {
    return { kind: 'read', format: 'fixture', read: { name, resources: [] } };
}
