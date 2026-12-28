import { isSchemaNode, unionMembers, type SchemaNode } from './schema-shape.js';

function unionWords(node: SchemaNode): string {
    return unionMembers(node)
        .map(typeWords)
        .filter((word) => word !== '')
        .join(' | ');
}

function declaredWords(node: SchemaNode): string {
    const declared = node['type'];

    if (Array.isArray(declared)) {
        return declared.join(' | ');
    }

    return typeof declared === 'string' ? declared : '';
}

/** What a schema says it takes, in its own words: its values, its type or the types of a union. */
export function typeWords(node: unknown): string {
    if (!isSchemaNode(node)) {
        return '';
    }

    if (typeof node['$ref'] === 'string') {
        return node['$ref'].slice(node['$ref'].lastIndexOf('/') + 1);
    }

    if (Array.isArray(node['enum'])) {
        return node['enum'].map(String).join(', ');
    }

    const words = declaredWords(node) || unionWords(node);

    if (words !== '') {
        return words;
    }

    return isSchemaNode(node['properties']) ? 'object' : '';
}
