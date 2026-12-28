import { fingerprintOf, type InteropResponseExample, TAG_SEPARATOR } from '@mandor/interop-core';
import { examplesApart, responseCodeOf, type ResponseExample } from '@mandor/schema';

import type { HttpOperation } from './map-operations.js';
import { folderTagOf } from './tag-folders.js';

/** What an operation answers under one code, and the component it names to say so. */
type Declared = { component: string | undefined; answers: InteropResponseExample[]; said: string };

type Member = {
    operation: HttpOperation;
    folders: readonly string[];
    declared: ReadonlyMap<string, Declared>;
};

/** The codes a level hands down, each with what it says. */
type Handed = ReadonlyMap<string, Declared>;

/** What stays with one operation once the levels above it hold what they share. */
export type OwnResponses = { responses: InteropResponseExample[]; notInheritedResponses: string[] };

export type CommonResponses = {
    /** The responses of each level, by its tag path; the collection is the empty path. */
    levels: ReadonlyMap<string, ResponseExample[]>;
    own: ReadonlyMap<HttpOperation, OwnResponses>;
};

function declaredOf({ http }: HttpOperation): Map<string, Declared> {
    const byCode = Map.groupBy(http.responses, ({ status }) => responseCodeOf(status));

    return new Map(
        [...byCode].map(([code, answers]) => {
            const component = http.commonResponses?.[answers[0]?.status ?? ''];

            return [code, { component, answers, said: fingerprintOf({ answers }) }];
        }),
    );
}

/** Each code an operation answers by naming a component. */
function namingsOf(members: readonly Member[]): { code: string; one: Declared }[] {
    return members.flatMap(({ declared }) =>
        [...declared]
            .filter(([, one]) => one.component !== undefined)
            .map(([code, one]) => ({ code, one })),
    );
}

/** Of each code, the component most operations name; on a tie, the first of the document. */
function mostNamed(members: readonly Member[]): Map<string, { one: Declared; count: number }> {
    const named = Map.groupBy(namingsOf(members), ({ code, one }) =>
        JSON.stringify([code, one.component, one.said]),
    );
    const most = new Map<string, { one: Declared; count: number }>();

    for (const group of named.values()) {
        const [first] = group;

        if (first !== undefined && group.length > (most.get(first.code)?.count ?? 0)) {
            most.set(first.code, { one: first.one, count: group.length });
        }
    }

    return most;
}

/** What a level writes: what more than half of the operations under it name, and none above says. */
function sharedBy(members: readonly Member[], above: Handed): Map<string, Declared> {
    return new Map(
        [...mostNamed(members)]
            .filter(
                ([code, { one, count }]) =>
                    count * 2 > members.length && above.get(code)?.said !== one.said,
            )
            .map(([code, { one }]) => [code, one]),
    );
}

/** An answer a status alone names takes the name of the component it was written as. */
function levelResponses(shared: Handed): ResponseExample[] {
    return examplesApart(
        [...shared.values()].flatMap(({ component, answers }) =>
            answers.map((answer) =>
                component !== undefined && answer.name === (answer.status || 'default')
                    ? { ...answer, name: component }
                    : answer,
            ),
        ),
    );
}

/** An operation keeps what it says differently, and sets aside the codes it does not answer. */
function ownResponses({ operation, declared }: Member, handed: Handed): OwnResponses {
    const taken = new Set(
        [...handed]
            .filter(([code, { said }]) => declared.get(code)?.said === said)
            .map(([code]) => code),
    );

    return {
        responses: operation.http.responses.filter(
            ({ status }) => !taken.has(responseCodeOf(status)),
        ),
        notInheritedResponses: [...handed]
            .filter(([code]) => !declared.has(code))
            .map(([, { answers }]) => answers[0]?.status ?? ''),
    };
}

type Walk = {
    levels: Map<string, ResponseExample[]>;
    own: Map<HttpOperation, OwnResponses>;
};

function walkLevel(
    walk: Walk,
    path: readonly string[],
    members: readonly Member[],
    above: Handed,
): void {
    const shared = sharedBy(members, above);
    const handed = new Map([...above, ...shared]);
    const below = members.filter(({ folders }) => folders.length > path.length);

    if (shared.size > 0) {
        walk.levels.set(path.join(TAG_SEPARATOR), levelResponses(shared));
    }

    for (const member of members.filter(({ folders }) => folders.length === path.length)) {
        walk.own.set(member.operation, ownResponses(member, handed));
    }

    for (const [name, inside] of Map.groupBy(below, ({ folders }) => folders[path.length] ?? '')) {
        walkLevel(walk, [...path, name], inside, handed);
    }
}

/**
 * What the operations of a document share, written once: a response of `components/responses`
 * named under one code by more than half of the operations of a level goes to that level, the
 * collection first and then the folder. Each operation still documents what the document said of
 * it, as `requestResponses` reads it back.
 */
export function commonResponsesOf(operations: readonly HttpOperation[]): CommonResponses {
    const walk: Walk = { levels: new Map(), own: new Map() };
    const members = operations.map((operation) => {
        const tag = folderTagOf(operation);

        return {
            operation,
            folders: tag === '' ? [] : tag.split(TAG_SEPARATOR),
            declared: declaredOf(operation),
        };
    });

    walkLevel(walk, [], members, new Map());

    return walk;
}
