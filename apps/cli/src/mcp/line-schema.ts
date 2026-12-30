import { requestLineSchema } from '@mandor/schema';
import { z } from 'zod';

import { JSON_TEXT } from './json-text.js';
import { outlinedList } from './outlined.js';

/** A line as an agent sends it: a key it does not have, in it or in its meta, is refused. */
export const LINE = requestLineSchema
    .extend({
        enabled: z.boolean().default(true).describe('false keeps the line without sending it.'),
        meta: requestLineSchema.shape.meta.unwrap().strict().optional(),
        schema: JSON_TEXT.optional(),
    })
    .strict();

/** What a line holds, told once where lines go. */
export const LINES_OUTLINE =
    'Lines {key, value, bare? (a query name sent with no =), enabled? (false keeps it unsent), description?, required?, explode? (one item of a list sent by repeating its name), schema?, meta?: {type: "string"|"number"|"integer"|"boolean", enumValues, default, min, max, required, deprecated}}: the whole list, in order.';

/**
 * A line of query, headers, path params or fields, as an agent sends it. The app adds what the
 * line does not say; a list sent is the whole list, in the order the lines go. It takes all a line
 * says of itself, because an agent hands back the list it read, and what went missing here would
 * go missing in the file.
 */
export const LINES = outlinedList(LINES_OUTLINE, z.array(LINE)).exactOptional();
