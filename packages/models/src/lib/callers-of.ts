import { isSchemaNode } from './schema-shape.js';

/** The fields of a schema that call a model by name, at any depth, each name once. */
export function callersOf(schema: unknown, target: string): string[] {
    const found = new Set<string>();
    const walk = (value: unknown, field: string): void => {
        if (Array.isArray(value)) {
            value.forEach((each) => {
                walk(each, field);
            });

            return;
        }

        if (!isSchemaNode(value)) {
            return;
        }

        if (value['$ref'] === target && field !== '') {
            found.add(field);
        }

        for (const [key, inner] of Object.entries(value)) {
            walkKey(key, inner, field);
        }
    };

    const walkKey = (key: string, inner: unknown, field: string): void => {
        if (key === 'properties' && isSchemaNode(inner)) {
            for (const [name, property] of Object.entries(inner)) {
                walk(property, name);
            }

            return;
        }

        walk(inner, field);
    };

    walk(schema, '');

    return [...found];
}
