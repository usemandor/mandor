import { isRecord } from '../ir/is-record.js';
import { exactParse } from './exact-parse.js';

/** The schema as the object it is, when the text it came as is one the document can speak. */
export function parsedSchema(schema: string | undefined): Record<string, unknown> | undefined {
    if (schema === undefined || schema === '') {
        return undefined;
    }

    try {
        const parsed = exactParse(schema);

        return isRecord(parsed) ? parsed : undefined;
    } catch {
        return undefined;
    }
}

/** Whether there is a schema and no document can say it: half written, or JSON that is no object. */
export function isUnreadableSchema(schema: string): boolean {
    return schema !== '' && parsedSchema(schema) === undefined;
}
