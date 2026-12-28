import { degradation, type Degradation } from '@mandor/interop-core';
import { unknownKeys } from '../document/unknown-keys.js';

// What the mapping consumes whole. `info` gives its title and lets the rest go; `components` gives
// its security and the schemas the `$ref` already followed.
const KNOWN = ['openapi', 'info', 'servers', 'paths', 'components', 'security', 'tags'];

/**
 * What the root of the document carries that nothing maps: `webhooks`, `externalDocs`, an
 * extension. The model carries it as written; no workspace holds it, so an import says of each
 * that it does not enter.
 */
export function rootExtrasOf(document: Record<string, unknown>): {
    extras: Record<string, unknown>;
    notes: Degradation[];
} {
    const extras = unknownKeys(document, KNOWN);

    return {
        extras,
        notes: Object.keys(extras).map((key) => degradation('sectionDropped', { key })),
    };
}
