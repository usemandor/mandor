import {
    objectsOf,
    readSchema,
    referencedBy,
    type SchemaObject,
} from '../instance-assist/schema-tree.js';
import { typesOf } from '../instance-assist/schema-facts.js';

/** Whether the type, the constant and the list of values of one schema leave room for a text. */
function ownAdmits(schema: SchemaObject): boolean {
    const types = typesOf([schema]);
    const listed: unknown = schema['enum'];
    const values: unknown[] = Array.isArray(listed) ? listed : [];

    return (
        (types.length === 0 || types.includes('string')) &&
        (!('const' in schema) || typeof schema['const'] === 'string') &&
        (values.length === 0 || values.some((value) => typeof value === 'string'))
    );
}

/** Whether a choice has a branch a text may take; no choice at all leaves it free. */
function choiceAdmits(choice: unknown, admits: (schema: SchemaObject) => boolean): boolean {
    if (!Array.isArray(choice)) {
        return true;
    }

    const branches: unknown[] = choice;

    return branches.some((branch) => branch === true) || objectsOf(branches).some(admits);
}

/** `path` holds the schemas being read, so one that calls itself is read once on the way down. */
function admitsText(root: SchemaObject, schema: SchemaObject, path: Set<SchemaObject>): boolean {
    if (path.has(schema)) {
        return true;
    }

    function admits(member: SchemaObject): boolean {
        return admitsText(root, member, path);
    }

    path.add(schema);

    const all = [...referencedBy(root, schema), ...objectsOf(schema['allOf'])];
    const answer =
        ownAdmits(schema) &&
        all.every(admits) &&
        choiceAdmits(schema['anyOf'], admits) &&
        choiceAdmits(schema['oneOf'], admits);

    path.delete(schema);

    return answer;
}

/**
 * Whether no text could meet a schema, told by its types alone: it asks an object, an array or
 * another value at its root. A text that is not read as JSON is then none it can judge.
 */
export function refusesText(text: string): boolean {
    const schema = readSchema(text);

    return schema !== undefined && !admitsText(schema, schema, new Set());
}
