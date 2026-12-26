import { firstNameThat } from '../import/named-apart.js';
import type { InteropPayloadSchema } from './interop-document.js';

/**
 * Keeps the schema a message promises and says the name it is kept under: the one of the message,
 * or that name with a number when another message called alike promises something else.
 */
export function claimPayloadSchema(
    schemas: Record<string, InteropPayloadSchema>,
    name: string,
    schema: InteropPayloadSchema,
): string {
    const claimed = firstNameThat(
        name,
        (each) => !Object.hasOwn(schemas, each) || schemas[each]?.text === schema.text,
    );

    schemas[claimed] = schema;

    return claimed;
}
