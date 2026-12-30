import { resolveTemplates, resolveText, type VariableScope } from '@mandor/vars';

/**
 * Why a secret left as its `{{name}}`, as whoever decided it saw it. Saying it never changes
 * which secrets stay.
 */
export const WITHHELD_CAUSES = [
    'no-value',
    'undeclared',
    'moved-by-script',
    'moved-by-variables',
    'unnamed-address',
    'call-url',
    'written-by-script',
    'named-in-variables',
    'polling',
] as const;

export type WithheldCause = (typeof WITHHELD_CAUSES)[number];

/** The cause of each name that stayed. */
export type WithheldCauses = Record<string, WithheldCause>;

export function causesOf(
    names: readonly string[],
    causeOf: (name: string) => WithheldCause,
): WithheldCauses {
    return Object.fromEntries(names.map((name) => [name, causeOf(name)]));
}

/** Why a send or a socket lives with every secret off. */
export type Off = {
    /** The scripts or the values of the call took it elsewhere; false: nothing names where it goes. */
    elsewhere: boolean;
    /** The values of the call alone would have taken it elsewhere. */
    byAsked: boolean;
    urlByCall?: boolean | undefined;
};

export function offCause({ elsewhere, byAsked, urlByCall }: Off): WithheldCause {
    if (!elsewhere) {
        return urlByCall === true ? 'call-url' : 'unnamed-address';
    }

    return byAsked ? 'moved-by-variables' : 'moved-by-script';
}

/** The secret names that the templates a script wrote hold, nested ones included. */
export function namesWritten(
    templates: Readonly<Record<string, string>>,
    written: ReadonlySet<string>,
    scope: VariableScope,
): ReadonlySet<string> {
    const only = Object.entries(templates).filter(([key]) => written.has(key));
    const resolved = resolveTemplates(Object.fromEntries(only), scope, { secretsOff: () => true });

    return new Set(resolved.withheld);
}

type Reach = {
    scope: VariableScope;
    /** The names the call brought in its values. */
    asked: readonly string[];
    /** What the text a script wrote holds. */
    written?: ReadonlySet<string> | undefined;
};

/**
 * Why a name stayed in a send that keeps its other secrets: the text a script wrote holds it, or
 * a value nests it, one of the call or one a script set.
 */
export function reachedCause({ scope, asked, written }: Reach): (name: string) => WithheldCause {
    return (name) => {
        const nested = asked.some((each) =>
            resolveText(`{{${each}}}`, scope).withheld?.includes(name),
        );

        return nested && written?.has(name) !== true ? 'named-in-variables' : 'written-by-script';
    };
}
