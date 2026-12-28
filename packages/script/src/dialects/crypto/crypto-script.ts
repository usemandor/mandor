import type { AnyNode, CallExpression, Identifier, Program } from 'acorn';

import type { Binding } from '../bindings.js';
import { wordOf } from '../chain-words.js';
import { namesIn, type Names } from '../held-values.js';

import type { ApiRoot } from './api-roots.js';

/** A script as its crypto is read. */
export type CryptoScript = {
    source: string;
    /** The names of the variables marked secret: a script reads none of their values. */
    secrets: ReadonlySet<string>;
    names: Names;
    /** The binding each name read means. */
    bindings: ReadonlyMap<AnyNode, Binding>;
    /** The nodes that name CryptoJS. */
    libraries: ReadonlySet<AnyNode>;
    /** The bindings read as an object, as `secret.trim()`: their text would be that of the name. */
    takenApart: ReadonlySet<Binding>;
};

/** Whether the name read at the end of `ancestors` is read as an object. */
function isHeldAsObject(ancestors: readonly AnyNode[]): boolean {
    const holder = ancestors.at(-2);

    return holder?.type === 'MemberExpression' && holder.object === ancestors.at(-1);
}

export function cryptoScript(
    program: Program,
    source: string,
    secrets: ReadonlySet<string>,
    roots: readonly ApiRoot[],
): CryptoScript {
    const names = namesIn(program);
    const bindings = new Map<AnyNode, Binding>();
    const takenApart = new Set<Binding>();
    const libraries = roots.filter(({ api }) => api === 'cryptojs');

    for (const [binding, reads] of names.reads) {
        for (const node of reads.flatMap((ancestors) => ancestors.slice(-1))) {
            bindings.set(node, binding);
        }

        if (reads.some(isHeldAsObject)) {
            takenApart.add(binding);
        }
    }

    return {
        bindings,
        libraries: new Set(libraries.map(({ node }) => node)),
        names,
        secrets,
        source,
        takenApart,
    };
}

/** The path `node` reads off CryptoJS, as `enc.Utf8.parse`; none when it starts elsewhere. */
export function libraryPath(script: CryptoScript, node: AnyNode): string | undefined {
    if (script.libraries.has(node)) {
        return '';
    }

    if (node.type !== 'MemberExpression' || node.computed) {
        return undefined;
    }

    const base = libraryPath(script, node.object);

    if (base === undefined) {
        return undefined;
    }

    return [base, wordOf(node)].filter((word) => word !== '').join('.');
}

/** The path a call of CryptoJS goes through; none for any other node. */
export function calledPath(script: CryptoScript, node: AnyNode): string | undefined {
    if (node.type !== 'CallExpression') {
        return undefined;
    }

    return libraryPath(script, node.callee);
}

export function bindingRead(script: CryptoScript, node: Identifier): Binding {
    return script.bindings.get(node) ?? node.name;
}

/** What each write of a name gives it; a write that is not a plain one gives no value. */
export function writtenTo(script: CryptoScript, binding: Binding): (AnyNode | undefined)[] {
    const writes = script.names.writes.get(binding) ?? [];

    return writes.map((write) => {
        if (write.type === 'VariableDeclarator') {
            return write.init;
        }

        if (write.operator !== '=') {
            return undefined;
        }

        return write.right;
    });
}

/** The value of a name written once, or none. */
export function soleValue(script: CryptoScript, node: Identifier): AnyNode | undefined {
    const values = writtenTo(script, bindingRead(script, node));

    return values.length === 1 ? values[0] : undefined;
}

/** The arguments of a call, when it has as many as asked and none is spread. */
export function plainArguments(call: CallExpression, count: number): AnyNode[] | undefined {
    const plain = call.arguments.filter((argument) => argument.type !== 'SpreadElement');

    return call.arguments.length === count && plain.length === count ? plain : undefined;
}
