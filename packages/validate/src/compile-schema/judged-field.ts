import type { JSONPath } from 'jsonc-parser';

/** How far one keyword takes a path of a schema, and what that adds to the field of the value. */
type Move = { eats: number; adds: string };

type Name = JSONPath[number] | undefined;

function child(name: Name): Move {
    return { eats: 2, adds: `/${String(name).replaceAll('~', '~0').replaceAll('/', '~1')}` };
}

/** Any field or item below: the keyword names none. */
function anyChild(): Move {
    return { eats: 1, adds: '/*' };
}

/** A branch of a list or of a name, which describes the very value its parent describes. */
function branch(): Move {
    return { eats: 2, adds: '' };
}

function sameValue(): Move {
    return { eats: 1, adds: '' };
}

/** A definition is reached only by a reference, so it is named by itself. */
function definitionIn(keyword: string): (name: Name) => Move {
    return (name) => ({ eats: 2, adds: `${keyword}/${String(name)}` });
}

const MOVES: Partial<Record<string, (name: Name) => Move>> = {
    $defs: definitionIn('$defs'),
    additionalItems: anyChild,
    additionalProperties: anyChild,
    allOf: branch,
    anyOf: branch,
    contains: anyChild,
    definitions: definitionIn('definitions'),
    dependencies: branch,
    dependentSchemas: branch,
    else: sameValue,
    if: sameValue,
    items: (name) => (typeof name === 'number' ? child(name) : anyChild()),
    not: sameValue,
    oneOf: branch,
    patternProperties: () => ({ eats: 2, adds: '/*' }),
    prefixItems: child,
    properties: child,
    propertyNames: anyChild,
    then: sameValue,
    unevaluatedItems: anyChild,
    unevaluatedProperties: anyChild,
};

/**
 * The field of a value that the schema at `path` judges, as a JSON Pointer with `*` for any field
 * or item, and empty for the value itself. It is what a person calls the thing a rule is about.
 */
export function judgedField(path: JSONPath): string {
    let field = '';

    for (let at = 0; at < path.length;) {
        const move = (MOVES[String(path[at])] ?? sameValue)(path[at + 1]);

        field += move.adds;
        at += move.eats;
    }

    return field;
}
