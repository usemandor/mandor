import type { Unfilled } from './unfilled-names.js';
import { causesOf, type WithheldCauses } from './withheld-causes.js';

/** The names an answer tells: each key is there only when there is something to say. */
export type ToldNames = {
    secretsWithheld?: string[];
    /** Why each of them stayed, where whoever held it said it. */
    withheldCauses?: WithheldCauses;
    undefinedVariables?: string[];
};

/**
 * What a send says of the names it left written: the secrets a destination that moved got none
 * of and those this machine holds no value for, and the variables nothing defines.
 */
export function toldNames(
    withheld: readonly string[],
    unfilled?: Unfilled,
    held: WithheldCauses = {},
): ToldNames {
    const unvalued = unfilled?.secrets ?? [];
    const secrets = [...new Set([...withheld, ...unvalued])];
    const variables = unfilled?.undefinedVariables ?? [];
    const causes = {
        ...causesOf(unvalued, (name) =>
            unfilled?.undeclared?.includes(name) === true ? 'undeclared' : 'no-value',
        ),
        ...held,
    };

    return {
        ...(secrets.length === 0 ? {} : { secretsWithheld: secrets }),
        ...(Object.keys(causes).length === 0 ? {} : { withheldCauses: causes }),
        ...(variables.length === 0 ? {} : { undefinedVariables: variables }),
    };
}
