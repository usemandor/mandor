import type { AnyNode, MemberExpression } from 'acorn';

import { readAs, renamed, uncommented, type DialectRule, type ScriptEdit } from './dialect.js';
import { legacyTest } from './legacy-tests.js';

type Entry = readonly [string, DialectRule];

/** What every object has: read off `environment`, such a name is no value it holds. */
const OBJECT_NAMES: ReadonlySet<string> = new Set(Object.getOwnPropertyNames(Object.prototype));

const unmatched: DialectRule = () => undefined;

function isWritten(member: MemberExpression, holder: AnyNode | undefined): boolean {
    return (
        holder?.type === 'UpdateExpression' ||
        (holder?.type === 'AssignmentExpression' && holder.left === member) ||
        (holder?.type === 'UnaryExpression' && holder.operator === 'delete')
    );
}

/** `environment.hasOwnProperty(name)`, which asks what `has` of `mandor` asks. */
function askedFor(
    kept: string,
    member: MemberExpression,
    holder: AnyNode | undefined,
): ScriptEdit[] | undefined {
    const { object, property } = member;

    if (holder?.type !== 'CallExpression' || holder.callee !== member) {
        return undefined;
    }

    if (property.type !== 'Identifier' || property.name !== 'hasOwnProperty') {
        return undefined;
    }

    return holder.arguments.length === 1
        ? [{ from: object.start, text: `${kept}.has`, to: member.end }]
        : undefined;
}

/** `environment[name]`: the brackets become the parentheses of `get`, the name stays as written. */
function computedGet(
    kept: string,
    { object, property, end }: MemberExpression,
): ScriptEdit[] | undefined {
    if (property.type === 'SequenceExpression') {
        return undefined;
    }

    return [
        { from: object.start, text: `${kept}.get(`, to: property.start },
        { from: property.end, text: ')', to: end },
    ];
}

function namedGet(
    kept: string,
    source: string,
    { object, property, end }: MemberExpression,
): ScriptEdit[] {
    const name = source.slice(property.start, property.end);

    return [{ from: object.start, text: `${kept}.get('${name}')`, to: end }];
}

/** What `mandor` has for `member`, read off the object whose values `kept` gives by name. */
function editsFor(
    kept: string,
    source: string,
    member: MemberExpression,
    holder: AnyNode | undefined,
): ScriptEdit[] | undefined {
    const { computed, property } = member;

    if (!computed && property.type === 'Identifier' && OBJECT_NAMES.has(property.name)) {
        return askedFor(kept, member, holder);
    }

    // What these objects held was never a function.
    if (holder?.type === 'CallExpression' && holder.callee === member) {
        return undefined;
    }

    return computed ? computedGet(kept, member) : namedGet(kept, source, member);
}

/**
 * The rule of an object that held each value as a member, which `kept` of `mandor` gives by name.
 * A member read is the value; written, or the object taken whole, there is nothing alike.
 */
function heldByName(kept: string): DialectRule {
    return ({ ancestors, named, source }) => {
        const member = ancestors.at(-2);
        const holder = ancestors.at(-3);

        if (member?.type !== 'MemberExpression' || member.object !== named) {
            return undefined;
        }

        if (isWritten(member, holder)) {
            return undefined;
        }

        const edits = editsFor(kept, source, member, holder);

        return edits && uncommented(source, edits);
    };
}

/** A text of the request: writing it did nothing there, and in `mandor` it would change the send. */
function readOnly(text: string): DialectRule {
    const read = readAs(text);

    return (match) => {
        const member = match.ancestors.at(-1);
        const holder = match.ancestors.at(-2);

        return member?.type === 'MemberExpression' && isWritten(member, holder)
            ? undefined
            : read(match);
    };
}

/** The names the older API of Postman left loose in a script, with no root before them. */
export const LEGACY_GLOBALS = [
    'data',
    'environment',
    'globals',
    'iteration',
    'request',
    'responseBody',
    'responseCode',
    'responseCookies',
    'responseHeaders',
    'responseTime',
    'tests',
];

/** What has an exact match among them, and among the getters under `postman.`. */
export const LEGACY_GLOBAL_RULES: readonly Entry[] = [
    ['environment', heldByName('mandor.variables')],
    ['globals', heldByName('mandor.variables')],
    ['postman.getResponseHeader', renamed('mandor.response.headers.get')],
    ['responseBody', readAs('mandor.response.text()')],
    ['request.headers', heldByName('mandor.request.headers')],
    ['request.method', readOnly('mandor.request.method')],
    ['request.url', readOnly('mandor.request.url')],
    // The sandbox of Postman added `has` to a text: those of `mandor` have none.
    ['request.method.has', unmatched],
    ['request.url.has', unmatched],
    ['responseBody.has', unmatched],
    ['responseCode.code', readAs('mandor.response.status')],
    ['responseTime', readAs('mandor.response.time')],
    ['tests', legacyTest],
];
