/**
 * The cases of a spec that opens the app, read from the syntax: the title of each one and all the
 * code it runs that is written in its own file.
 */

import { parse } from '@typescript-eslint/parser';

function childrenOf(node) {
    return Object.values(node)
        .flat()
        .filter((child) => typeof child?.type === 'string');
}

function nodesUnder(node) {
    return [node, ...childrenOf(node).flatMap(nodesUnder)];
}

/** `test('…', fn)`; `test.skip`, `test.beforeAll` and the like are no case. */
function isCase(node) {
    return (
        node.type === 'CallExpression' &&
        node.callee.type === 'Identifier' &&
        node.callee.name === 'test' &&
        node.arguments.length > 1
    );
}

function titleOf(node) {
    if (node.type === 'TemplateLiteral') {
        return node.quasis.map((quasi) => quasi.value.raw).join('');
    }

    return String(node.value ?? '');
}

function calledNames(node) {
    return nodesUnder(node)
        .filter((each) => each.type === 'CallExpression' && each.callee.type === 'Identifier')
        .map((each) => each.callee.name);
}

/** The case and every function of the file it reaches, each one once. */
function reachedFrom(node, functions, seen = new Set()) {
    const next = calledNames(node).filter((name) => functions.has(name) && !seen.has(name));

    for (const name of next) {
        seen.add(name);
    }

    return [node, ...next.flatMap((name) => reachedFrom(functions.get(name), functions, seen))];
}

/**
 * @param {string} text
 * @returns {{ line: number; title: string; code: string }[]} `line` counts from zero
 */
export function e2eCases(text) {
    const tree = parse(text, { loc: true, range: true });
    const nodes = nodesUnder(tree);
    const functions = new Map(
        nodes
            .filter((node) => node.type === 'FunctionDeclaration')
            .map((node) => [node.id.name, node]),
    );

    return nodes.filter(isCase).map((node) => ({
        line: node.loc.start.line - 1,
        title: titleOf(node.arguments[0]),
        code: reachedFrom(node, functions)
            .map((each) => text.slice(...each.range))
            .join('\n'),
    }));
}
