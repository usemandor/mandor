import type { Environment, Variable } from '@mandor/schema';

import { firstNameThat } from '../import/named-apart.js';
import type { InteropServer } from '../ir/interop-document.js';
import { urlProtocolOf } from '../ir/url-protocol.js';
import { addressRows, type AddressValues, addressValuesOf } from './address-values.js';
import type { PlacedRequest } from './requests-of-workspace.js';
import { splitUrl } from './split-url.js';
import { templatedUrlOf, variableNamesIn, writtenWith } from './templated-url.js';

/** Where the values of the variables of a head come from, besides the environment asked. */
export type HeadSources = {
    environments: readonly Environment[];
    globals: readonly Variable[];
    levels: PlacedRequest['levels'];
    /** The urls say the values where there are some, in place of naming the variables. */
    filled?: boolean | undefined;
};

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

    const perEnvironment = environmentServersOf(head, sources);

    return perEnvironment.length > 0
        ? perEnvironment
        : [serverOf(addressOf(head, valuesIn(sources), sources.filled), undefined, names[0])];
}

function environmentServersOf(head: string, sources: HeadSources): InteropServer[] {
    const taken = new Set<string>();

    return sources.environments.flatMap((environment) => {
        const values = valuesIn(sources, environment);

        if (!values.saidByEnvironment(head)) {
            return [];
        }

        const name = firstNameThat(environment.name, (each) => !taken.has(each));

        taken.add(name);

        return [serverOf(addressOf(head, values, sources.filled), name)];
    });
}

/** The values a head is written with: folders, environment, collection and workspace, closest first. */
function valuesIn(
    { environments, globals, levels }: HeadSources,
    environment?: Environment,
): AddressValues {
    return addressValuesOf({
        environments,
        environmentId: environment?.id ?? null,
        globals,
        folders: levels.slice(0, -1).map((level) => level.settings.variables),
        collection: levels.at(-1)?.settings.variables ?? [],
    });
}

/**
 * Whether an environment says some address of the requests, as the servers of a document take
 * it: one that does is a server. `baseUrl` when no request is written with a variable.
 */
export function environmentSaysAddressOf(
    workspace: Pick<HeadSources, 'environments' | 'globals'>,
    requests: readonly PlacedRequest[],
): (environment: Environment) => boolean {
    const written = requests
        .map(({ url, levels }) => ({ head: splitUrl(url).head, levels }))
        .filter(({ head }) => variableNamesIn(head).length > 0);
    const asked = written.length > 0 ? written : [{ head: '{{baseUrl}}', levels: [] }];

    return (environment) =>
        asked.some(({ head, levels }) =>
            valuesIn({ ...workspace, levels }, environment).saidByEnvironment(head),
        );
}

type Address = { url: string; variables: InteropServer['variables']; filled: string };

/** The head as a document writes it, with what it stands for once the variables are filled. */
function addressOf(head: string, values: AddressValues, fill = false): Address {
    const template = values.aliasOf(head);
    const written = fill ? filledWhereKnown(template, values) : template;
    const { url, variables } = templatedUrlOf(written, addressRows(written, values));
    const filled = filledOf(template, values);

    return template === head
        ? { ...withScheme(url, filled), variables }
        : { url, variables, filled };
}

/** A url that names no scheme goes out with `http://`; the sender decides it, so the document does. */
function withScheme(url: string, filled: string): Address {
    const scheme = !filled.includes('://') && UNSCHEMED.test(filled) ? 'http://' : '';

    return { url: `${scheme}${url}`, variables: {}, filled: `${scheme}${filled}` };
}

function filledOf(template: string, { valueOf }: AddressValues): string {
    return writtenWith(template, (name) => valueOf(name) ?? '');
}

function filledWhereKnown(template: string, { valueOf }: AddressValues): string {
    return writtenWith(template, (name) => {
        const value = valueOf(name) ?? '';

        return value === '' ? `{{${name}}}` : value;
    });
}

/** The slashes an address ends with: a path opens with its own, and the two would be written. */
const END_SLASHES = /(?<=[^/])\/+$/u;

/** The variable an address ends with, as a document writes it. */
const ENDS_IN_VARIABLE = /\{([^{}]+)\}$/u;

function withoutEndSlash({ url, variables, filled }: Address): Address {
    const name = ENDS_IN_VARIABLE.exec(url)?.[1] ?? '';
    const last = variables[name];
    const trimmed =
        last === undefined
            ? variables
            : { ...variables, [name]: { ...last, default: last.default.replace(END_SLASHES, '') } };

    return { url: url.replace(END_SLASHES, ''), variables: trimmed, filled };
}

function serverOf(written: Address, name: string | undefined, fallback = ''): InteropServer {
    const address = withoutEndSlash(written);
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
