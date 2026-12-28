import type { AnyNode, AssignmentExpression, MemberExpression, Program } from 'acorn';
import { ancestor } from 'acorn-walk';

import { uncommented, type DialectRule, type ForeignMatch, type ScriptEdit } from './dialect.js';

/** An assignment `tests[name] = value`, with the nodes around it, the program first. */
type Case = { member: MemberExpression; node: AssignmentExpression; path: readonly AnyNode[] };

type NamedCase = Case & { name: string };

/** What may run a statement inside it more than once: a loop, or a function, called or handed on. */
const REPEATS: ReadonlySet<string> = new Set([
    'ArrowFunctionExpression',
    'DoWhileStatement',
    'ForInStatement',
    'ForOfStatement',
    'ForStatement',
    'FunctionDeclaration',
    'FunctionExpression',
    'WhileStatement',
]);

// A value that waits, or a send the bulb would make wait, cannot go into a function that does not.
const WAITS = /\b(?:await|sendRequest)\b/u;

/** The name of a case as far as the script tells it: its text, when no run is needed for it. */
function nameOf(source: string, { computed, property }: MemberExpression): string {
    if (property.type === 'Literal') {
        return String(property.value);
    }

    const written = source.slice(property.start, property.end);

    return computed ? `[${written}]` : written;
}

function casesIn(source: string, program: Program): NamedCase[] {
    const cases: NamedCase[] = [];

    ancestor(program, {
        AssignmentExpression: (node, _state, path) => {
            const { left } = node;

            if (left.type === 'MemberExpression' && isTests(left.object)) {
                cases.push({ member: left, name: nameOf(source, left), node, path: [...path] });
            }
        },
    });

    return cases;
}

function isTests(object: MemberExpression['object']): boolean {
    return object.type === 'Identifier' && object.name === 'tests';
}

/** Each script is asked about each of its cases: they are gathered once. */
const gathered = new WeakMap<Program, readonly NamedCase[]>();

/** Whether two assignments sit in the two branches of one `if`, so that a run makes only one. */
function apart(one: readonly AnyNode[], other: readonly AnyNode[]): boolean {
    const at = one.findIndex((node, index) => node !== other[index]);
    const fork = one[at - 1];

    if (fork?.type !== 'IfStatement') {
        return false;
    }

    const taken: readonly unknown[] = [one[at], other[at]];

    return taken.includes(fork.consequent) && taken.includes(fork.alternate);
}

/** A name the script writes as a text of its own is one and the same however often it runs. */
function rewritten(member: MemberExpression, path: readonly AnyNode[]): boolean {
    const fixed = !member.computed || member.property.type === 'Literal';

    return fixed && path.some(({ type }) => REPEATS.has(type));
}

/** The assignment a use of `tests` is, when it is a whole statement `tests[name] = value`. */
function assignedBy({ ancestors, named }: ForeignMatch): Case | undefined {
    const [statement, node, member] = ancestors.slice(-4, -1);

    if (member?.type !== 'MemberExpression' || member.object !== named) {
        return undefined;
    }

    if (node?.type !== 'AssignmentExpression' || node.left !== member || node.operator !== '=') {
        return undefined;
    }

    if (statement?.type !== 'ExpressionStatement') {
        return undefined;
    }

    return { member, node, path: ancestors.slice(0, -2) };
}

/**
 * Whether Postman would keep one result of the name of this case out of several: it kept the last
 * one written, and `mandor.test` keeps them all.
 */
function overwritten({ source, program }: ForeignMatch, { member, node, path }: Case): boolean {
    const cases = gathered.get(program) ?? casesIn(source, program);
    const name = nameOf(source, member);

    gathered.set(program, cases);

    return (
        rewritten(member, path) ||
        cases.some(
            (other) => other.name === name && other.node !== node && !apart(path, other.path),
        )
    );
}

/** The case as `mandor.test` words it: it passes while the value is truthy, as it did there. */
function written(source: string, { member, node }: Case): ScriptEdit[] {
    const { computed, property } = member;
    const value = node.right;
    const end = { from: value.end, text: ').to.be.ok)', to: node.end };

    if (computed) {
        return [
            { from: node.start, text: 'mandor.test(', to: property.start },
            { from: property.end, text: ', () => mandor.expect(', to: value.start },
            end,
        ];
    }

    const name = nameOf(source, member);

    return [
        { from: node.start, text: `mandor.test('${name}', () => mandor.expect(`, to: value.start },
        end,
    ];
}

/** `tests[name] = value`, the case of the older API of Postman. */
export const legacyTest: DialectRule = (match) => {
    const found = assignedBy(match);

    if (found === undefined || overwritten(match, found)) {
        return undefined;
    }

    const { right } = found.node;

    if (
        right.type === 'SequenceExpression' ||
        WAITS.test(match.source.slice(right.start, right.end))
    ) {
        return undefined;
    }

    return uncommented(match.source, written(match.source, found));
};
