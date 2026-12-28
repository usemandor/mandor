import type { FolderChainLevel } from '@mandor/schema';
import { chainValues, composeScope, resolveText, sameDestination } from '@mandor/vars';

/**
 * What may name a host for a call that brought a secret or a url of its own, one map a source: the plain
 * values of each environment of the workspace, those of the globals and what the person handed.
 */
export type NamingValues = readonly Readonly<Record<string, string>>[];

/** Of an environment scope, what says who may name a host. */
export type NamingScope = {
    /** Set only when the call brought a secret or a url of its own. */
    naming?: NamingValues;
    chain: readonly FolderChainLevel[];
};

/**
 * Whether a send may carry secrets to the host it goes to. A call that brought neither a secret
 * nor a url of its own asks nothing. Otherwise one of the sources has to name the host: one of its values is an
 * address of it, or the url as written only reaches it with the values of that source.
 */
export function namesDestination(
    { naming, chain }: NamingScope,
    template: string,
    final: string,
): boolean {
    if (naming === undefined) {
        return true;
    }

    const levels = chainValues(chain);
    const alone = resolveText(template, composeScope({ chain: levels })).text;

    return naming.some(
        (values) =>
            Object.values(values).some((value) => sameDestination(value, final)) ||
            (!sameDestination(alone, final) &&
                sameDestination(
                    resolveText(template, composeScope({ chain: levels, environment: values }))
                        .text,
                    final,
                )),
    );
}
