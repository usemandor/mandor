import type { AnyNode, CallExpression, Identifier, Program } from 'acorn';
import { ancestor } from 'acorn-walk';

import { bindingOf, type Binding } from '../bindings.js';
import { wordOf } from '../chain-words.js';
import type { ScriptRange } from '../dialect.js';

/** The two libraries a script signs with that Mandor does not bring. */
type Api = 'cryptojs' | 'node';

/** Where a script names one of them: the node, and those from the program down to it. */
export type ApiRoot = { api: Api; node: AnyNode; ancestors: readonly AnyNode[] };

/** A `const x = require(…)` of one of them: it goes once everything it gave is written anew. */
export type Requirement = { api: Api; statement: ScriptRange; cut: ScriptRange };

export type ApiRoots = { roots: ApiRoot[]; requirements: Requirement[] };

const MODULES: ReadonlyMap<unknown, Api> = new Map([
    ['crypto-js', 'cryptojs'],
    ['crypto', 'node'],
]);

const GLOBALS: ReadonlyMap<string, Api> = new Map([
    ['CryptoJS', 'cryptojs'],
    ['crypto', 'node'],
]);

/** What the `crypto` of the web has too: read off a `crypto`, it is no use of Node. */
const WEB_MEMBERS: ReadonlySet<string> = new Set(['randomUUID', 'getRandomValues', 'subtle']);

type Search = ApiRoots & { source: string; aliases: Map<Binding, Api> };

function apiRequired(call: CallExpression, ancestors: readonly AnyNode[]): Api | undefined {
    const [argument, ...others] = call.arguments;
    const { callee } = call;

    if (callee.type !== 'Identifier' || callee.name !== 'require' || others.length > 0) {
        return undefined;
    }

    if (argument?.type !== 'Literal' || typeof bindingOf('require', ancestors) !== 'string') {
        return undefined;
    }

    return MODULES.get(argument.value);
}

/** The statement, and what goes with it: the line break after it. */
function rangesOf(source: string, { start, end }: AnyNode): Omit<Requirement, 'api'> {
    const broken = /^\r?\n/u.exec(source.slice(end));
    const to = end + (broken?.[0].length ?? 0);

    return { statement: { from: start, to: end }, cut: { from: start, to } };
}

/** A `require` that only names the library is a requirement; one read at once is a root. */
function required(search: Search, call: CallExpression, ancestors: readonly AnyNode[]): void {
    const api = apiRequired(call, ancestors);
    const holder = ancestors.at(-2);
    const statement = ancestors.at(-3);

    if (api === undefined) {
        return;
    }

    if (
        holder?.type === 'VariableDeclarator' &&
        holder.id.type === 'Identifier' &&
        statement?.type === 'VariableDeclaration' &&
        statement.declarations.length === 1
    ) {
        search.aliases.set(holder.id, api);
        search.requirements.push({ api, ...rangesOf(search.source, statement) });

        return;
    }

    search.roots.push({ api, ancestors: [...ancestors], node: call });
}

function isWeb(node: Identifier, holder: AnyNode | undefined): boolean {
    return (
        node.name === 'crypto' &&
        !(holder?.type === 'MemberExpression' && !WEB_MEMBERS.has(wordOf(holder)))
    );
}

function named(search: Search, node: Identifier, ancestors: readonly AnyNode[]): void {
    const binding = bindingOf(node.name, ancestors);
    const api = typeof binding === 'string' ? GLOBALS.get(node.name) : search.aliases.get(binding);

    if (api === undefined || (api === 'node' && isWeb(node, ancestors.at(-2)))) {
        return;
    }

    search.roots.push({ api, ancestors: [...ancestors], node });
}

/** Every place a script names CryptoJS or the `crypto` of Node, and the requires that bring them. */
export function apiRootsIn(program: Program, source: string): ApiRoots {
    const search: Search = { aliases: new Map(), requirements: [], roots: [], source };
    const names: { node: Identifier; ancestors: AnyNode[] }[] = [];

    ancestor(program, {
        CallExpression: (node, _state, ancestors: AnyNode[]) => {
            required(search, node, ancestors);
        },
        Identifier: (node, _state, ancestors: AnyNode[]) => {
            names.push({ node, ancestors: [...ancestors] });
        },
    });

    // The names are read once every require is known: a use may come before it in the source.
    names.forEach(({ node, ancestors }) => {
        named(search, node, ancestors);
    });

    return { requirements: search.requirements, roots: search.roots };
}
