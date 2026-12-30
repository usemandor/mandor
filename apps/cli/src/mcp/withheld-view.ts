import type { WithheldCauses } from '@mandor/runner';

import { type HintReader, secretSentences } from '../run/secrets-hint.js';

type Told = {
    secretsWithheld?: string[] | undefined;
    withheldCauses?: WithheldCauses | undefined;
};

/** An agent reads the hint by what its server was started with. */
export function readerOf({ allow }: { allow: { secretsEnv: boolean } }): HintReader {
    return allow.secretsEnv ? 'agent' : 'agent-without-env';
}

/** The causes of one or more sends as what to do about them: nothing when none stayed. */
export function secretsHint(
    sends: readonly Told[],
    reader: HintReader,
): { secretsHint?: string; withheldCauses?: undefined } {
    const sentences = secretSentences(
        sends.map((send) => send.withheldCauses),
        reader,
    );

    return {
        ...(sentences.length === 0 ? {} : { secretsHint: sentences.join(' ') }),
        // The causes are said, not answered: the answer lists names.
        withheldCauses: undefined,
    };
}

function listOf({ secretsWithheld = [] }: Told): string {
    return secretsWithheld.toSorted().join('\n');
}

/**
 * The requests of a run as they tell what stayed: the names once at the top when every one lost
 * the same, so a long run says it once; on each request when they differ. The hint is one for
 * the run.
 */
export function withheldView<T extends Told>(requests: readonly T[], reader: HintReader) {
    const lists = new Set(requests.map(listOf));
    const told = requests.find((request) => request.secretsWithheld !== undefined);
    const said = requests.map((request) => ({ ...request, withheldCauses: undefined }));

    if (told === undefined) {
        return { requests: said };
    }

    const hint = secretsHint(requests, reader);

    if (lists.size > 1) {
        return { ...hint, requests: said };
    }

    return {
        secretsWithheld: told.secretsWithheld,
        ...hint,
        requests: said.map((request) => ({ ...request, secretsWithheld: undefined })),
    };
}
