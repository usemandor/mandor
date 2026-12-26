import { parse, type ParseError } from 'jsonc-parser';

import { maskedTemplates } from '../template-mask/template-mask.js';

/** One property an object schema declares, as a reader needs it said. */
export type SchemaField = {
    description: string;
    name: string;
    required: boolean;
    /** `string[]`, `string | null`, the last step of a reference; empty when it says none. */
    type: string;
};

type Node = Record<string, unknown>;

function isNode(value: unknown): value is Node {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * The properties of the first level of a schema as it is written, comments and trailing commas
 * included; nothing for one that declares none or does not read, which is shown as text instead.
 */
export function schemaFields(text: string): SchemaField[] | null {
    const errors: ParseError[] = [];
    const schema: unknown = parse(maskedTemplates(text), errors, { allowTrailingComma: true });
    const properties = isNode(schema) ? schema['properties'] : undefined;

    if (errors.length > 0 || !isNode(schema) || !isNode(properties)) {
        return null;
    }

    const owed: unknown[] = Array.isArray(schema['required']) ? schema['required'] : [];
    const fields = Object.entries(properties).map(([name, property]) => ({
        description: descriptionOf(property),
        name,
        required: owed.includes(name),
        type: typeOf(property),
    }));

    return fields.length === 0 ? null : fields;
}

function descriptionOf(property: unknown): string {
    if (!isNode(property) || typeof property['description'] !== 'string') {
        return '';
    }

    return property['description'];
}

function typeOf(property: unknown): string {
    if (!isNode(property)) {
        return '';
    }

    const { $ref: reference, type } = property;

    if (typeof reference === 'string') {
        return reference.slice(reference.lastIndexOf('/') + 1);
    }

    if (Array.isArray(property['enum'])) {
        return 'enum';
    }

    if (type === 'array') {
        return listOf(property['items']);
    }

    return namedTypes(type) ?? choiceOf(property['anyOf'] ?? property['oneOf']);
}

function listOf(items: unknown): string {
    const each = typeOf(items);

    if (each === '') {
        return 'array';
    }

    return each.includes(' | ') ? `(${each})[]` : `${each}[]`;
}

function namedTypes(type: unknown): string | undefined {
    if (typeof type === 'string') {
        return type;
    }

    return Array.isArray(type) ? type.join(' | ') : undefined;
}

function choiceOf(choices: unknown): string {
    if (!Array.isArray(choices)) {
        return '';
    }

    // A choice that says no type adds nothing, and two that say the same one say it once.
    return [...new Set(choices.map(typeOf).filter((type) => type !== ''))].join(' | ');
}
