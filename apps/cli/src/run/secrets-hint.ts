import type { WithheldCause, WithheldCauses } from '@mandor/runner';

import { processVariableOf } from '../values/handed-values.js';

/**
 * Who reads the hint: a terminal, or an agent through a tool, which may not have been started
 * with what reads the variables of the process.
 */
export type HintReader = 'terminal' | 'agent' | 'agent-without-env';

/** The names of one cause, as a sentence says them. */
type Named = {
    names: string;
    written: string;
    variables: string;
    one: boolean;
};

type Sentence = (named: Named, reader: HintReader) => string;

/** How each reader picks an environment, and what else a value of the process asks of it. */
const PICK: Record<HintReader, { environment: string; variable: string }> = {
    terminal: { environment: 'pass --env', variable: '' },
    agent: { environment: 'pass it as "environment"', variable: '' },
    'agent-without-env': {
        environment: 'pass it as "environment"',
        variable: ' and start the server with --allow-secrets-env',
    },
};

function otherAddress(reader: HintReader): string {
    return `For another address, write an environment with it and ${PICK[reader].environment}.`;
}

/** One sentence per cause, in the order they are told. Its way out goes with it. */
const SENTENCES: Record<WithheldCause, Sentence> = {
    'no-value': ({ names, variables, one }, reader) =>
        `${names} ${one ? 'has' : 'have'} no value here: set ${variables}${PICK[reader].variable}.`,
    undeclared: ({ names, variables, one }, reader) =>
        `${names} ${one ? 'has' : 'have'} no value here: no environment or global in use declares ${one ? 'it' : 'them'}, so ${variables} is not read. To use one that does, ${PICK[reader].environment}.`,
    'moved-by-script': ({ names }, reader) =>
        `Held back ${names}: a script moved the address. ${otherAddress(reader)}`,
    'moved-by-variables': ({ names }, reader) =>
        `Held back ${names}: \`variables\` moved the address. ${otherAddress(reader)}`,
    'unnamed-address': ({ names }, reader) =>
        `Held back ${names}: the call hands a secret in \`variables\` and no environment names this address. ${otherAddress(reader)}`,
    'call-url': ({ names }, reader) =>
        `Held back ${names}: the address came in the curl and no environment names it. ${otherAddress(reader)}`,
    'written-by-script': ({ names, written }) =>
        `Held back ${names}: a script wrote the text that holds it. Write ${written} in the request itself.`,
    'named-in-variables': ({ names, written }) =>
        `Held back ${names}: a value in \`variables\` names it, and such a value gets no secret. Write ${written} in the request or the environment.`,
    polling: ({ names }) =>
        `Held back ${names}: a script shaped a Socket.IO that may poll. Set its engineTransport to "websocket-only".`,
};

function namedOf(names: readonly string[]): Named {
    return {
        names: names.map((name) => `\`${name}\``).join(', '),
        written: names.map((name) => `{{${name}}}`).join(', '),
        variables: names.map(processVariableOf).join(', '),
        one: names.length === 1,
    };
}

/** The names of every send that lost them to one cause, once each. */
function namesOf(causes: readonly WithheldCauses[], cause: WithheldCause): string[] {
    const named = causes.flatMap((each) => Object.entries(each));

    return [...new Set(named.filter(([, why]) => why === cause).map(([name]) => name))];
}

/** What happened to the secrets that stayed: only the causes that did, each with its names. */
export function secretSentences(
    causes: readonly (WithheldCauses | undefined)[],
    reader: HintReader,
): string[] {
    const told = causes.filter((each) => each !== undefined);

    return (Object.keys(SENTENCES) as WithheldCause[]).flatMap((cause) => {
        const names = namesOf(told, cause);

        return names.length === 0 ? [] : [SENTENCES[cause](namedOf(names), reader)];
    });
}
