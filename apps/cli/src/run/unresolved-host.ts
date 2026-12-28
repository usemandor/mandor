import { scanTemplate, type TemplateSegment } from '@mandor/schema';

import type { RunEnvironment } from './run-environment.js';
import { UnresolvedHostError } from './unresolved-host-error.js';

/** How the surface that sends is told an environment, and a value for this send only. */
type Words = { choose: string; hand: string };

/** What a person is told of a host with no value: what was chosen and what there is. */
export type HostHint = Words & {
    /** The name of the environment the send resolved against; null when none was. */
    chosen: string | null;
    available: readonly string[];
    /** How to name a workspace, on a send that has none: there is no environment to choose. */
    join?: string;
};

/** The words of the tools of an agent. */
export const TOOL_WORDS: Words = { choose: 'pass "environment"', hand: 'pass it in "variables"' };

/** The words of `mandor run`. */
export const RUN_WORDS: Words = { choose: 'pass --env', hand: 'pass it with --var' };

export function hostHint({ environment, available }: RunEnvironment, words: Words): HostHint {
    return { ...words, chosen: environment?.name ?? null, available };
}

function variableOf(segment: TemplateSegment): string[] {
    if (segment.kind === 'literal') {
        return [];
    }

    return [segment.name];
}

/** The variables the host of a url still holds, each once. */
export function hostVariables(url: string): string[] {
    const start = url.indexOf('://');

    if (start < 0) {
        return [];
    }

    const [authority = ''] = url.slice(start + 3).split(/[/?#]/u, 1);
    const host = authority.slice(authority.lastIndexOf('@') + 1);
    const names = scanTemplate(host).flatMap(variableOf);

    return [...new Set(names)];
}

/**
 * What to do about it. The only environment of a workspace is not picked for the person: with no
 * default it may well be one nobody meant to send to.
 */
function advice({ chosen, available, choose, hand, join }: HostHint): string {
    const [first, ...rest] = available;

    if (join !== undefined) {
        return `With no workspace there are no variables: ${join}, or ${hand}.`;
    }

    if (chosen !== null) {
        return `The environment "${chosen}" gives none: set it there (a secret is read from MANDOR_VAR_<NAME>), or ${hand}.`;
    }

    if (first === undefined) {
        return `The workspace has no environments: create one that gives it, or ${hand}.`;
    }

    if (rest.length === 0) {
        return `No environment is chosen: the workspace has one, "${first}", and no default, so it is not picked for you: ${choose} with it.`;
    }

    const names = available.map((each) => `"${each}"`).join(', ');

    return `No environment is chosen: ${choose} with one of: ${names}.`;
}

export function unresolvedHostMessage(names: readonly string[], hint: HostHint): string {
    const held = names.map((each) => `{{${each}}}`).join(', ');
    const has = names.length === 1 ? 'has' : 'have';

    return `Nothing was sent: ${held} in the host of the url ${has} no value. ${advice(hint)}`;
}

/** Stops a url whose host no variable filled, before the network is asked for a name like it. */
export function assertResolvedHost(url: string, hint: HostHint): void {
    const names = hostVariables(url);

    if (names.length > 0) {
        throw new UnresolvedHostError(unresolvedHostMessage(names, hint));
    }
}
