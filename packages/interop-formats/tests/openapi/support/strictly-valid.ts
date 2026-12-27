import { validate } from '@readme/openapi-parser';

type ApiDocument = Parameters<typeof validate>[0];

function isApiDocument(value: unknown): value is ApiDocument {
    return typeof value === 'object' && value !== null && 'openapi' in value;
}

/**
 * What the validator of OpenAPI says against a document, with no rule softened as the import
 * softens them for the documents of others: what Mandor writes passes them all.
 */
export async function errorsOf(document: Record<string, unknown>): Promise<string[]> {
    const copy: unknown = structuredClone(document);

    if (!isApiDocument(copy)) {
        return ['not an OpenAPI document'];
    }

    const result = await validate(copy);

    return result.valid ? [] : result.errors.map((error) => error.message);
}
