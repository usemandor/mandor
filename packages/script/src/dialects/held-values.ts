import type {
    AnyNode,
    AssignmentExpression,
    Expression,
    Identifier,
    Program,
    VariableDeclarator,
} from 'acorn';
import { ancestor } from 'acorn-walk';

import { bindingOf, type Binding } from './bindings.js';
import { callOf, wordOf } from './chain-words.js';
import type { Dialect, DialectTable, ScriptEdit } from './dialect.js';
import {
    traceOf,
    type Ancestors,
    type Flow,
    type Read,
    type Source,
    type Trace,
} from './held-flow.js';

/** A root of another app's API in the script, the table that reads it and the path down to it. */
export type Root = { root: Identifier; table: DialectTable; ancestors: Ancestors };

/** A declarator that gives its name a value: one without it writes nothing. */
type Given = VariableDeclarator & { init: Expression };

type Write = AssignmentExpression | Given;

function isGiven(node: VariableDeclarator): node is Given {
    return node.init !== null && node.init !== undefined;
}

/** The reads and writes of each name of the script. */
export type Names = { reads: Map<Binding, Ancestors[]>; writes: Map<Binding, Write[]> };

/**
 * The values of a script kept under names of its own. `sources` are by their root, each with its
 * group: the values a same name keeps are converted together or not at all.
 */
export type HeldUses = {
    sources: ReadonlyMap<Identifier, { group: number; written: readonly ScriptEdit[] | undefined }>;
    reads: readonly (Read & { group: number; dialect: Dialect })[];
};

/** The source a root starts, or none: a send with its options alone, or a value a name may keep. */
function sourceAt({ ancestors, root, table }: Root): Source | undefined {
    const holder = ancestors.at(-2);

    if (holder?.type !== 'MemberExpression' || holder.object !== root || holder.computed) {
        return undefined;
    }

    const known = table.held?.get(`${root.name}.${wordOf(holder)}`);

    if (known === undefined) {
        return undefined;
    }

    const source = { dialect: table.dialect, held: known.held, root };

    if (known.written !== undefined) {
        const written = [{ from: holder.start, text: known.written, to: holder.end }];

        return { ...source, value: ancestors.slice(0, -1), written };
    }

    const sends = callOf(holder, ancestors.at(-3))?.arguments.length === 1;

    return sends ? { ...source, value: ancestors.slice(0, -2), written: undefined } : undefined;
}

function added<Key, Value>(map: Map<Key, Value[]>, key: Key, value: Value): void {
    const found = map.get(key) ?? [];

    found.push(value);
    map.set(key, found);
}

/** The reads and writes of every name of a script, by the binding they reach. */
export function namesIn(program: Program): Names {
    const names: Names = { reads: new Map(), writes: new Map() };

    ancestor(program, {
        AssignmentExpression: (node, _state, ancestors) => {
            if (node.left.type === 'Identifier') {
                added(names.writes, bindingOf(node.left.name, ancestors), node);
            }
        },
        Identifier: (node, _state, ancestors: AnyNode[]) => {
            added(names.reads, bindingOf(node.name, ancestors), [...ancestors]);
        },
        VariableDeclarator: (node, _state, ancestors) => {
            if (node.id.type === 'Identifier' && isGiven(node)) {
                added(names.writes, bindingOf(node.id.name, ancestors), node);
            }
        },
    });

    return names;
}

type Grouped = Trace & { group: number };

function moved(traces: readonly Grouped[], from: number, to: number): void {
    traces
        .filter(({ group }) => group === from)
        .forEach((trace) => {
            trace.group = to;
        });
}

/** A group for each trace, the same for those that reach a same name. */
function grouped(traces: readonly Trace[]): Grouped[] {
    const found = traces.map((trace, group) => ({ ...trace, group }));

    found.forEach((trace, index) => {
        found.slice(0, index).forEach((earlier) => {
            if ([...trace.bound].some((binding) => earlier.bound.has(binding))) {
                moved(found, earlier.group, trace.group);
            }
        });
    });

    return found;
}

function isNothing(value: AnyNode): boolean {
    return (
        (value.type === 'Literal' && value.value === null) ||
        (value.type === 'Identifier' && value.name === 'undefined')
    );
}

/** A name that keeps a source and is also given something else: what is read off it is either. */
function mixed(write: Write, fed: ReadonlySet<AnyNode>): Read[] {
    const assigned = write.type === 'AssignmentExpression';
    const value = assigned ? write.right : write.init;
    const target = assigned ? write.left : write.id;

    if (fed.has(write) || isNothing(value)) {
        return [];
    }

    return [{ edits: undefined, from: target.start, to: target.end }];
}

function readsOf({ bound, reads }: Trace, names: Names, flow: Flow): Read[] {
    const others = [...bound].flatMap((binding) =>
        (names.writes.get(binding) ?? []).flatMap((write) => mixed(write, flow.fed)),
    );

    return [...reads, ...others];
}

/** What the script keeps of the values of another app, and what it then reads off them. */
export function heldIn(program: Program, script: string, roots: readonly Root[]): HeldUses {
    const sources = roots.map(sourceAt).filter((source) => source !== undefined);

    if (sources.length === 0) {
        return { reads: [], sources: new Map() };
    }

    const names = namesIn(program);
    const flow: Flow = { fed: new Set(), reads: names.reads, script };
    const traces = grouped(
        sources
            .map((source) => traceOf(flow, source))
            // A value no name takes is no kept one: the rules of its name speak for it.
            .filter(({ bound, source }) => source.written === undefined || bound.size > 0),
    );
    const reads = new Map(
        traces.flatMap((trace) =>
            readsOf(trace, names, flow).map((read) => [
                read.from,
                { ...read, dialect: trace.source.dialect, group: trace.group },
            ]),
        ),
    );

    return {
        reads: [...reads.values()],
        sources: new Map(
            traces.map(({ group, source }) => [source.root, { group, written: source.written }]),
        ),
    };
}
