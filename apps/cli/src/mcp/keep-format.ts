import { z } from 'zod';

/** What a write of a body or a payload takes to have it saved byte for byte as it was sent. */
export const KEEP_FORMAT = z
    .boolean()
    .optional()
    .describe(
        'Without it a JSON body or payload sent in one line is saved laid out, only whitespace changed. true saves it as sent: a signed one.',
    );
