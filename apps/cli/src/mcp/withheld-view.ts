import { TOOL_SECRETS_HINT } from '../run/secrets-hint.js';

type Told = { secretsWithheld?: string[] | undefined };

/** The names of one answer with what to do about them: nothing when none stayed. */
export function secretsHint({ secretsWithheld }: Told): { secretsHint?: string } {
    return secretsWithheld === undefined ? {} : { secretsHint: TOOL_SECRETS_HINT };
}

function listOf({ secretsWithheld = [] }: Told): string {
    return secretsWithheld.toSorted().join('\n');
}

/**
 * The requests of a run as they tell what stayed: the names once at the top when every one lost
 * the same, so a long run says it once; on each request when they differ.
 */
export function withheldView<T extends Told>(requests: readonly T[]) {
    const lists = new Set(requests.map(listOf));
    const told = requests.find((request) => request.secretsWithheld !== undefined);

    if (told === undefined) {
        return { requests };
    }

    if (lists.size > 1) {
        return { ...secretsHint(told), requests };
    }

    return {
        secretsWithheld: told.secretsWithheld,
        ...secretsHint(told),
        requests: requests.map((request) => ({ ...request, secretsWithheld: undefined })),
    };
}
