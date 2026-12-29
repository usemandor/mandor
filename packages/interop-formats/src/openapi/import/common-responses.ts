import { fingerprintOf, type InteropResponseExample, TAG_SEPARATOR } from '@mandor/interop-core';
import { examplesApart, responseCodeOf, type ResponseExample } from '@mandor/schema';

import { responseKeyOf } from '../export/document-responses.js';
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

/** Each code each operation answers, with what it says under it. */
function answeredBy(members: readonly Member[]): { code: string; one: Declared }[] {
    return members.flatMap(({ declared }) => [...declared].map(([code, one]) => ({ code, one })));
}

/**
 * Of each code, what most operations answer among what some operation names a component to say,
 * under the first name the document gives it. What says the same is counted whether it names the
 * component or writes it out: once it leaves, all of them call it.
 */
function mostSaid(members: readonly Member[]): Map<string, { one: Declared; count: number }> {
    const alike = Map.groupBy(answeredBy(members), ({ code, one }) =>
        JSON.stringify([code, one.said]),
    );
    const most = new Map<string, { one: Declared; count: number }>();

    for (const group of alike.values()) {
        const named = group.find(({ one }) => one.component !== undefined);

        if (named !== undefined && group.length > (most.get(named.code)?.count ?? 0)) {
            most.set(named.code, { one: named.one, count: group.length });
        }
    }

    return most;
}

/** One operation alone says a response for itself: it is shared from two on. */
const SHARED_FROM = 2;

/** What a level writes: what more than half of the operations under it answer, and none above. */
function sharedBy(members: readonly Member[], above: Handed): Map<string, Declared> {
    return new Map(
        [...mostSaid(members)]
            .filter(
                ([code, { one, count }]) =>
                    count >= SHARED_FROM &&
                    count * 2 > members.length &&
                    above.get(code)?.said !== one.said,
            )
            .map(([code, { one }]) => [code, one]),
    );
}

/** The answer under the name of its component, without a text that only repeats that name. */
function namedAfter(answer: InteropResponseExample, component: string): InteropResponseExample {
    const { description, responseDescription, ...rest } = answer;

    return {
        ...rest,
        name: component,
        ...(description !== undefined && description !== component && { description }),
        ...(responseDescription !== undefined &&
            responseDescription !== component && { responseDescription }),
    };
}

/**
 * The responses of a level, by code: names that collide are numbered the same whatever order the
 * document writes its codes in. An answer a status alone names takes the name of the component it
 * was written as.
 */
function levelResponses(shared: Handed): ResponseExample[] {
    const byCode = [...shared].toSorted(([one], [other]) =>
        responseKeyOf(one).localeCompare(responseKeyOf(other)),
    );

    return examplesApart(
        byCode.flatMap(([, { component, answers }]) =>
            answers.map((answer) =>
                component !== undefined && answer.name === (answer.status || 'default')
                    ? namedAfter(answer, component)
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
 * that more than half of the operations of a level answer under one code goes to that level, the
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
