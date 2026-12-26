/**
 * Where a test file waits by a timer of its own: every `setTimeout` given a time other than zero,
 * whatever it is handed and however many lines it takes. Read from the syntax and not from the
 * text, so a call written inside a string is not one.
 */

import { parse } from '@typescript-eslint/parser';

/** The objects a global timer is also reached through; `test.setTimeout` is a budget, no wait. */
const GLOBALS = new Set(['globalThis', 'window']);

function namesTimer(callee) {
    if (callee.type === 'Identifier') {
        return callee.name === 'setTimeout';
    }

    return GLOBALS.has(callee.object?.name) && callee.property?.name === 'setTimeout';
}

function waits(node) {
    if (node.type !== 'CallExpression' || !namesTimer(node.callee)) {
        return false;
    }

    const time = node.arguments[1];

    return time !== undefined && !(time.type === 'Literal' && time.value === 0);
}

function childrenOf(node) {
    return Object.values(node)
        .flat()
        .filter((child) => typeof child?.type === 'string');
}

function waitsUnder(node) {
    const below = childrenOf(node).flatMap(waitsUnder);

    return waits(node) ? [node, ...below] : below;
}

/**
 * The lines, from zero, where the file starts a wait by the clock.
 *
 * @param {{ path: string; text: string }} file
 */
export function clockWaitLines(file) {
    // Most files name no timer, and reading their syntax would cost the gate seconds.
    if (!file.text.includes('setTimeout')) {
        return [];
    }

    const tree = parse(file.text, { jsx: /\.[jt]sx$/u.test(file.path), loc: true });

    return waitsUnder(tree).map((node) => node.loc.start.line - 1);
}
