import { type Environment, scanTemplate, type Variable } from '@mandor/schema';

import { firstNameThat } from '../import/named-apart.js';
import type { InteropServer } from '../ir/interop-document.js';
import { urlProtocolOf } from '../ir/url-protocol.js';
import type { PlacedRequest } from './requests-of-workspace.js';
import { tellableValueOf, templatedUrlOf, variableNamesIn, writtenWith } from './templated-url.js';

/** Where the values of the variables of a head come from, besides the environment asked. */
export type HeadSources = {
    environments: readonly Environment[];
    globals: readonly Variable[];
    levels: PlacedRequest['levels'];
    /** The urls say the values where there are some, in place of naming the variables. */
    filled?: boolean | undefined;
};

type ValueOf = (name: string) => string | undefined;

/** An address with no scheme of its own, as a sender reads it: `http://` goes in front. */
const UNSCHEMED = /^[^:/]/u;

/**
 * The servers one head stands for: one for each environment that gives a value to it, under the
 * name of the environment; when none does, one with the values the levels of the request give. A
 * secret, or a variable nobody defines, is named with an empty default and no value is told.
 */
export function serversOfHead(head: string, sources: HeadSources): InteropServer[] {
    const names = variableNamesIn(head);

    if (names.length === 0) {
        return [serverOf(withScheme(head, head), undefined)];
    }

    const perEnvironment = environmentServersOf(head, names, sources);

    return perEnvironment.length > 0
        ? perEnvironment
        : [serverOf(addressOf(head, valueIn(sources), sources.filled), undefined, names[0])];
}

function environmentServersOf(
    head: string,
    names: readonly string[],
    sources: HeadSources,
): InteropServer[] {
    const folders = sources.levels.slice(0, -1).flatMap((level) => level.settings.variables);
    const taken = new Set<string>();

    return sources.environments.flatMap((environment) => {
        const resolves = names.some(
            (name) =>
                !folders.some((each) => each.enabled && each.name === name) &&
                (tellableValueOf(name, environment.variables) ?? '') !== '',
        );

        if (!resolves) {
            return [];
        }

        const name = firstNameThat(environment.name, (each) => !taken.has(each));

        taken.add(name);

        const address = addressOf(head, valueIn(sources, environment), sources.filled);

        return [serverOf(address, name)];
    });
}

/** Where a variable takes its value: folders, environment, collection and workspace, closest first. */
function valueIn(sources: HeadSources, environment?: Environment): ValueOf {
    const { levels, globals } = sources;
    const layers: (readonly Variable[])[] = [
        ...levels.slice(0, -1).map((level) => level.settings.variables),
        environment?.variables ?? [],
        levels.at(-1)?.settings.variables ?? [],
        globals,
    ];

    return (name) => {
        const layer = layers.find((each) => each.some((row) => row.enabled && row.name === name));

        return layer === undefined ? undefined : tellableValueOf(name, layer);
    };
}

type Address = { url: string; variables: InteropServer['variables']; filled: string };

/** The head as a document writes it, with what it stands for once the variables are filled. */
function addressOf(head: string, valueOf: ValueOf, fill = false): Address {
    const single = singleNameOf(head);
    const value = single === undefined ? undefined : valueOf(single);
    const template = value === undefined || value === '' ? head : value;
    const written = fill ? filledWhereKnown(template, valueOf) : template;
    const rows = variableNamesIn(written).map((name) => ({
        name,
        value: valueOf(name) ?? '',
        enabled: true,
        secret: false,
    }));
    const { url, variables } = templatedUrlOf(written, rows);
    const filled = filledOf(template, valueOf);

    return template === head
        ? { ...withScheme(url, filled), variables }
        : { url, variables, filled };
}

/** A url that names no scheme goes out with `http://`; the sender decides it, so the document does. */
function withScheme(url: string, filled: string): Address {
    const scheme = !filled.includes('://') && UNSCHEMED.test(filled) ? 'http://' : '';

    return { url: `${scheme}${url}`, variables: {}, filled: `${scheme}${filled}` };
}

/** The name of a head that is one variable and nothing else: its value is the address. */
function singleNameOf(head: string): string | undefined {
    const [only, ...rest] = scanTemplate(head);

    return rest.length === 0 && only?.kind === 'variable' ? only.name : undefined;
}

function filledOf(template: string, valueOf: ValueOf): string {
    return writtenWith(template, (name) => valueOf(name) ?? '');
}

function filledWhereKnown(template: string, valueOf: ValueOf): string {
    return writtenWith(template, (name) => {
        const value = valueOf(name) ?? '';

        return value === '' ? `{{${name}}}` : value;
    });
}

function serverOf(address: Address, name: string | undefined, fallback = ''): InteropServer {
    const host = address.filled.replace(/^[^:/]*:\/\//u, '').split('/')[0] ?? '';
    const shown = host.replace(/^:|:$/gu, '') === '' ? fallback : host;

    return {
        name: name ?? shown,
        url: address.url,
        protocol: urlProtocolOf(address.filled),
        security: [],
        variables: address.variables,
        extras: {},
    };
}
