import type { AnyNode, CallExpression, Identifier, MemberExpression } from 'acorn';
import { full } from 'acorn-walk';

import { wordOf } from '../chain-words.js';
import { byType, on, type NodeTable } from '../node-table.js';
import { POSTMAN_SCOPES } from '../postman-dialect.js';

import {
    bindingRead,
    calledPath,
    soleValue,
    writtenTo,
    type CryptoScript,
} from './crypto-script.js';
import { kindOf } from './library-calls.js';

/** A read of a variable marked secret, which is written as `{{name}}`. */
export type SecretRead = { node: AnyNode; name: string };

const READERS: ReadonlySet<string> = new Set([
    ...POSTMAN_SCOPES.map((scope) => `pm.${scope}.get`),
    ...[...POSTMAN_SCOPES, 'baseEnvironment'].map((scope) => `insomnia.${scope}.get`),
    'postman.getEnvironmentVariable',
    'postman.getGlobalVariable',
    'bru.getVar',
    'bru.getEnvVar',
    'bru.getGlobalEnvVar',
    'mandor.variables.get',
]);

/** The objects the oldest scripts of Postman read a variable off. */
const HOLDERS: ReadonlySet<string> = new Set(['environment', 'globals']);

/** A name a placeholder can write. */
const PLACEHOLDER_NAME = /^[^\s{}'\\]+$/u;

const DOTTED: NodeTable<[], string> = new Map([
    on('Identifier', ({ name }) => name),
    // A computed name that only running would tell reads as no word, which names no reader.
    on('MemberExpression', (member) => `${dotted(member.object)}.${wordOf(member)}`),
]);

function dotted(node: AnyNode): string {
    return byType(DOTTED, node) ?? '';
}

function calledName({ callee, arguments: given }: CallExpression): unknown {
    const [first] = given;

    if (given.length !== 1 || !READERS.has(dotted(callee)) || first?.type !== 'Literal') {
        return undefined;
    }

    return first.value;
}

function memberName(member: MemberExpression): unknown {
    return HOLDERS.has(dotted(member.object)) ? wordOf(member) : undefined;
}

const NAMES: NodeTable<[], unknown> = new Map([
    on('CallExpression', calledName),
    on('MemberExpression', memberName),
]);

function secretName(script: CryptoScript, node: AnyNode): string | undefined {
    const name = byType(NAMES, node);

    if (typeof name !== 'string' || !PLACEHOLDER_NAME.test(name)) {
        return undefined;
    }

    return script.secrets.has(name) ? name : undefined;
}

/** Whether the value of a secret is anywhere under `node`, straight or through names. */
export function holdsSecret(
    script: CryptoScript,
    node: AnyNode,
    seen = new Set<unknown>(),
): boolean {
    let found = false;

    full(node, (inner) => {
        found ||= secretName(script, inner) !== undefined || boundHolds(script, inner, seen);
    });

    return found;
}

function boundHolds(script: CryptoScript, node: AnyNode, seen: Set<unknown>): boolean {
    if (node.type !== 'Identifier') {
        return false;
    }

    const binding = bindingRead(script, node);

    if (seen.has(binding)) {
        return false;
    }

    seen.add(binding);

    return writtenTo(script, binding).some(
        (value) => value !== undefined && holdsSecret(script, value, seen),
    );
}

function joined(
    script: CryptoScript,
    parts: readonly AnyNode[],
): readonly SecretRead[] | undefined {
    const found = parts.map((part) => secretsIn(script, part));
    const reads = found.flatMap((each) => each ?? []);

    return found.includes(undefined) ? undefined : reads;
}

function named(script: CryptoScript, node: Identifier): readonly SecretRead[] | undefined {
    const value = soleValue(script, node);

    if (!holdsSecret(script, node)) {
        return [];
    }

    if (value === undefined || script.takenApart.has(bindingRead(script, node))) {
        return undefined;
    }

    return secretsIn(script, value);
}

/** How a secret may reach what is signed: whole, glued to other text, or as its UTF-8 bytes. */
const CARRIERS: NodeTable<[CryptoScript], readonly SecretRead[] | undefined | null> = new Map([
    on('BinaryExpression', ({ left, operator, right }, script: CryptoScript) =>
        operator === '+' && left.type !== 'PrivateIdentifier'
            ? (joined(script, [left, right]) ?? null)
            : undefined,
    ),
    on('TemplateLiteral', ({ expressions }, script: CryptoScript) => {
        return joined(script, expressions) ?? null;
    }),
    on('CallExpression', (node, script: CryptoScript) => {
        const [argument, ...others] = node.arguments;
        const parsed = calledPath(script, node) === 'enc.Utf8.parse' && others.length === 0;

        return parsed && argument !== undefined && argument.type !== 'SpreadElement'
            ? (secretsIn(script, argument) ?? null)
            : undefined;
    }),
    on('Identifier', (node, script: CryptoScript) => named(script, node) ?? null),
]);

/**
 * The reads of secrets a signed value is made of, or `undefined` when one reaches it through
 * anything that would not keep the text of `{{name}}` as it is.
 */
export function secretsIn(script: CryptoScript, node: AnyNode): readonly SecretRead[] | undefined {
    const name = secretName(script, node);

    if (name !== undefined) {
        return [{ name, node }];
    }

    // A signature writes its own secrets when it is converted.
    if (kindOf(script, node) === 'digest') {
        return [];
    }

    const carried = byType(CARRIERS, node, script);

    if (carried !== undefined) {
        return carried ?? undefined;
    }

    return holdsSecret(script, node) ? undefined : [];
}
