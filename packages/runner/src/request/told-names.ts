import type { Unfilled } from './unfilled-names.js';

/** The names an answer tells: each key is there only when there is something to say. */
export type ToldNames = { secretsWithheld?: string[]; undefinedVariables?: string[] };

/**
 * What a send says of the names it left written: the secrets a destination that moved got none
 * of and those this machine holds no value for, and the variables nothing defines.
 */
export function toldNames(withheld: readonly string[], unfilled?: Unfilled): ToldNames {
    const secrets = [...new Set([...withheld, ...(unfilled?.secrets ?? [])])];
    const variables = unfilled?.undefinedVariables ?? [];

    return {
        ...(secrets.length === 0 ? {} : { secretsWithheld: secrets }),
        ...(variables.length === 0 ? {} : { undefinedVariables: variables }),
    };
}
