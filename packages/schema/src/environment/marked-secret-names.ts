import type { Variable } from './variable.js';

/**
 * The names marked secret among some variables, whether they are on or off and whether this machine
 * has a value for them: the mark is on the name, so it holds for a value that comes from elsewhere.
 */
export function markedSecretNames(variables: readonly Variable[]): string[] {
    return variables.filter((variable) => variable.secret).map((variable) => variable.name);
}
