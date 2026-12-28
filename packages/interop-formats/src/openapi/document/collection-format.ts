import { asRecord, isRecord } from '@mandor/interop-core';

/** The key the format of a Swagger 2.0 list is kept under: the styles of OpenAPI cannot say it. */
export const COLLECTION_FORMAT = 'x-collection-format';

/** Notes on each parameter of a Swagger 2.0 document how its list is written, before it is lifted. */
export function keepCollectionFormats(document: unknown): void {
    const { parameters, paths } = asRecord(document);
    const items = Object.values(asRecord(paths)).map(asRecord);
    const operations = items.flatMap((item) => Object.values(item).map(asRecord));
    const listed = [...items, ...operations].flatMap((node) => listOf(node['parameters']));

    for (const parameter of [...Object.values(asRecord(parameters)), ...listed]) {
        noteFormat(parameter);
    }
}

function listOf(value: unknown): unknown[] {
    return Array.isArray(value) ? value : [];
}

function noteFormat(parameter: unknown): void {
    if (isRecord(parameter) && typeof parameter['collectionFormat'] === 'string') {
        parameter[COLLECTION_FORMAT] = parameter['collectionFormat'];
    }
}
