import { closestMatch } from 'leven';
import { z } from 'zod';

import { issuesTold } from './told-issues.js';

/** How far a name written wrong may be from the field it resembles. */
const NEAR = 3;

/** The start two names must share for the shorter one to stand for the longer. */
const STEM = 3;

/** Whether the program was installed again since the server started. */
let updated: () => boolean = () => false;

/** Has every refusal of an unknown field say so once the program was installed again. */
export function watchUpdates(check: () => boolean): void {
    updated = check;
}

function resembles(name: string, sent: string): boolean {
    const [short, long] = [name.toLowerCase(), sent.toLowerCase()].toSorted(
        (one, other) => one.length - other.length,
    ) as [string, string];

    return short === long || (short.length >= STEM && long.startsWith(short));
}

/** The field it resembles, or all the tool takes where it resembles none. */
function hintFor(sent: string, known: readonly string[]): string {
    const maxDistance = Math.min(NEAR, Math.ceil(sent.length / 3));
    const near =
        known.find((name) => resembles(name, sent)) ?? closestMatch(sent, known, { maxDistance });

    if (near !== undefined) {
        return `Did you mean "${near}"?`;
    }

    return known.length === 0 ? 'It takes no field.' : `It takes: ${known.join(', ')}.`;
}

function refusal(sent: readonly string[], known: readonly string[]): string {
    const told = sent.map((each) => `Unknown field "${each}". ${hintFor(each, known)}`);

    if (updated()) {
        told.push('Mandor was updated since this server started: restart the session.');
    }

    return told.join(' ');
}

/** Has the refusals of a schema say which field is wrong, inside a union too. */
function withBranchesTold<Schema extends z.ZodType>(schema: Schema): Schema {
    schema['~standard'] = {
        ...schema['~standard'],
        async validate(value: unknown) {
            const result = await schema.safeParseAsync(value);

            return result.success
                ? { value: result.data }
                : { issues: issuesTold(result.error.issues) };
        },
    };

    return schema;
}

/**
 * What a tool takes. A field it does not know is refused and never dropped: the agent would
 * believe it did something.
 */
export function toolArguments<Shape extends z.ZodRawShape>(shape: Shape) {
    const known = Object.keys(shape);

    const schema = z.strictObject(shape, {
        error(issue) {
            if (issue.code !== 'unrecognized_keys') {
                return undefined;
            }

            return refusal(issue.keys, known);
        },
    });

    return withBranchesTold(schema);
}
