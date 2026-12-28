import type { AnyNode, Identifier, MemberExpression, Pattern } from 'acorn';

import { bindingOf, type Binding } from './bindings.js';
import { callOf, wordOf } from './chain-words.js';
import type { Dialect, Held, ScriptEdit, ScriptRange } from './dialect.js';
import { readOfHeld } from './held-members.js';
import { byType, on, type NodeTable } from './node-table.js';

/** The nodes from the program down to one of them, which is the last. */
export type Ancestors = readonly AnyNode[];

/** A value of another app's API a script may keep, where it arises and how `mandor` writes it. */
export type Source = {
    root: Identifier;
    dialect: Dialect;
    held: Held;
    /** The path down to the value: the call that sends, or the member named. */
    value: Ancestors;
    /** The edits of the source itself; none when the rule of its name writes it. */
    written: readonly ScriptEdit[] | undefined;
};

/** What a kept value changes, or has no match for when `edits` is missing. */
export type Read = ScriptRange & { edits: readonly ScriptEdit[] | undefined };

/** What one source reaches: the names that keep it, and what is read off them. */
export type Trace = { source: Source; bound: Set<Binding>; reads: Read[] };

/** What every trace of a script shares: its reads by name, and the writes that carried a source. */
export type Flow = { reads: ReadonlyMap<Binding, Ancestors[]>; fed: Set<AnyNode>; script: string };

type Walk = { flow: Flow; trace: Trace };

/** The value `ancestors` end with goes into `target`: a name keeps it, a pattern takes it apart. */
function into(walk: Walk, target: Pattern, ancestors: Ancestors): void {
    if (target.type !== 'Identifier') {
        walk.trace.reads.push({ edits: undefined, from: target.start, to: target.end });

        return;
    }

    bind(walk, bindingOf(target.name, ancestors));
}

function member(walk: Walk, node: MemberExpression, ancestors: Ancestors): void {
    const read = { ancestors, member: node, source: walk.flow.script };
    const edits = readOfHeld(walk.trace.source.held, read);

    if (edits === undefined || edits.length > 0) {
        walk.trace.reads.push({ edits, from: node.start, to: node.end });
    }
}

/** A write carries the value `ancestors` end with to its target. */
function carried(walk: Walk, write: AnyNode, target: Pattern, ancestors: Ancestors): void {
    walk.flow.fed.add(write);
    into(walk, target, ancestors.slice(0, -1));
}

/** Where a value goes, by what holds it: awaited, kept under a name, or read at once. */
const HOLDERS: NodeTable<[Walk, Ancestors], void> = new Map([
    on('AwaitExpression', (_holder, walk: Walk, ancestors: Ancestors) => {
        follow(walk, ancestors.slice(0, -1));
    }),
    // The name a declarator or an assignment writes is no read: what arrives here is its value.
    on('VariableDeclarator', (holder, walk: Walk, ancestors: Ancestors) => {
        carried(walk, holder, holder.id, ancestors);
    }),
    on('AssignmentExpression', (holder, walk: Walk, ancestors: Ancestors) => {
        carried(walk, holder, holder.left, ancestors);
    }),
    on('MemberExpression', (holder, walk: Walk, ancestors: Ancestors) => {
        if (holder.object === ancestors.at(-1)) {
            member(walk, holder, ancestors.slice(0, -1));
        }
    }),
]);

function follow(walk: Walk, ancestors: Ancestors): void {
    byType(HOLDERS, ancestors.at(-2), walk, ancestors);
}

function bind(walk: Walk, binding: Binding): void {
    if (walk.trace.bound.has(binding)) {
        return;
    }

    walk.trace.bound.add(binding);
    walk.flow.reads.get(binding)?.forEach((ancestors) => {
        follow(walk, ancestors);
    });
}

/** A send read on by `.then`: the first parameter of what it calls keeps the answer. */
function thenOf(walk: Walk, ancestors: Ancestors): boolean {
    const holder = ancestors.at(-2);

    if (holder?.type !== 'MemberExpression' || wordOf(holder) !== 'then') {
        return false;
    }

    const callback = callOf(holder, ancestors.at(-3))?.arguments[0];

    if (callback?.type === 'ArrowFunctionExpression' || callback?.type === 'FunctionExpression') {
        const [parameter] = callback.params;

        if (parameter !== undefined) {
            into(walk, parameter, [...ancestors.slice(0, -2), callback]);
        }
    }

    return true;
}

/** What makes a name take a value, as `const env = pm.environment`. */
const TAKERS: NodeTable<[AnyNode | undefined], boolean> = new Map([
    on(
        'VariableDeclarator',
        ({ id, init }, value: AnyNode | undefined) => init === value && id.type === 'Identifier',
    ),
    on(
        'AssignmentExpression',
        ({ left, right }, value: AnyNode | undefined) =>
            right === value && left.type === 'Identifier',
    ),
]);

function isKept(ancestors: Ancestors): boolean {
    return byType(TAKERS, ancestors.at(-2), ancestors.at(-1)) === true;
}

/**
 * Follows a source to every name that keeps it. A value a rule of its own writes, as a send, is
 * read wherever it goes; any other counts only once a name takes it, since the rules of its
 * members speak for the rest.
 */
export function traceOf(flow: Flow, source: Source): Trace {
    const walk: Walk = { flow, trace: { bound: new Set(), reads: [], source } };
    const sent = source.written === undefined;

    if (sent ? !thenOf(walk, source.value) : isKept(source.value)) {
        follow(walk, source.value);
    }

    return walk.trace;
}
