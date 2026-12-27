import { z } from 'zod';

import { EXIT_CODE } from '../cli/exit-code.js';
import type { ToolAnswer } from './tool-session.js';

/** How the server of the SDK opens the refusal of an input its schema does not take. */
const INVALID_INPUT = 'Input validation error';

/** A run that answers this did not go well, however well the tool did its part. */
const RED = z.object({ passed: z.literal(false) });

/** The code an answer leaves: refused for its input or by the tool, or what it says of itself. */
export function exitCodeOf({ refused, text }: ToolAnswer): number {
    if (refused) {
        return text.startsWith(INVALID_INPUT) ? EXIT_CODE.usage : EXIT_CODE.refused;
    }

    return RED.safeParse(JSON.parse(text)).success ? EXIT_CODE.failed : EXIT_CODE.passed;
}
