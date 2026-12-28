import type { AnyNode, Identifier, Pattern, VariableDeclaration } from 'acorn';
import { recursive } from 'acorn-walk';

import { listOf, on, type NodeTable } from './node-table.js';

/** A name as one scope declares it: the declaring identifier, or the name when nothing declares it. */
export type Binding = Identifier | string;

/** The names each kind of pattern declares. */
const PATTERNS: NodeTable<[], readonly Identifier[]> = new Map([
    on('Identifier', (node) => [node]),
    on('ObjectPattern', ({ properties }) =>
        properties.flatMap((property) =>
            namesOf('argument' in property ? property.argument : property.value),
        ),
    ),
    on('ArrayPattern', ({ elements }) => elements.flatMap(namesOf)),
    on('RestElement', ({ argument }) => namesOf(argument)),
    on('AssignmentPattern', ({ left }) => namesOf(left)),
]);

/** A hole of an array pattern declares nothing. */
function namesOf(pattern: Pattern | null): readonly Identifier[] {
    return listOf(PATTERNS, pattern);
}

function declared({ declarations }: VariableDeclaration): Identifier[] {
    return declarations.flatMap(({ id }) => namesOf(id));
}

/** The name of a function or a class, which only an `export default` leaves out. */
function named({ id }: { id?: Identifier | null }): Identifier[] {
    return [id].filter((found) => found !== undefined && found !== null);
}

/** What a statement declares for the block that holds it: a `var` belongs to the function. */
const STATEMENTS: NodeTable<[], readonly Identifier[]> = new Map([
    on('VariableDeclaration', (node) => {
        if (node.kind === 'var') {
            return [];
        }

        return declared(node);
    }),
    on('FunctionDeclaration', named),
    on('ClassDeclaration', named),
]);

function inBlock(node: AnyNode | null | undefined): readonly Identifier[] {
    return listOf(STATEMENTS, node);
}

/** Every `var` under a node, which belongs to the function around it: none of an inner function. */
function hoisted(node: AnyNode): Identifier[] {
    const found: Identifier[] = [];

    recursive(node, undefined, {
        Function: () => undefined,
        VariableDeclaration: (declaration) => {
            if (declaration.kind === 'var') {
                found.push(...declared(declaration));
            }
        },
    });

    return found;
}

function ofFunction({ body, params }: { body: AnyNode; params: Pattern[] }): Identifier[] {
    return [...params.flatMap(namesOf), ...hoisted(body)];
}

/** What each kind of node declares for the names read under it. */
const SCOPES: NodeTable<[], readonly Identifier[]> = new Map([
    on('ArrowFunctionExpression', ofFunction),
    on('BlockStatement', ({ body }) => body.flatMap(inBlock)),
    on('CatchClause', ({ param }) => namesOf(param ?? null)),
    on('ForInStatement', ({ left }) => inBlock(left)),
    on('ForOfStatement', ({ left }) => inBlock(left)),
    on('ForStatement', ({ init }) => inBlock(init)),
    on('FunctionDeclaration', ofFunction),
    on('FunctionExpression', (node) => [...ofFunction(node), ...named(node)]),
    on('Program', (node) => [...node.body.flatMap(inBlock), ...hoisted(node)]),
    on('StaticBlock', ({ body }) => body.flatMap(inBlock)),
    on('SwitchStatement', ({ cases }) =>
        cases.flatMap(({ consequent }) => consequent.flatMap(inBlock)),
    ),
]);

// Every read of a script asks its scopes again: each is worked out once.
const declaredOnce = new WeakMap<AnyNode, readonly Identifier[]>();

function declaredBy(node: AnyNode): readonly Identifier[] {
    const names = declaredOnce.get(node) ?? listOf(SCOPES, node);

    declaredOnce.set(node, names);

    return names;
}

/** The binding `name` means where `ancestors` end: that of the nearest scope that declares it. */
export function bindingOf(name: string, ancestors: readonly AnyNode[]): Binding {
    for (const node of ancestors.toReversed()) {
        const found = declaredBy(node).find((identifier) => identifier.name === name);

        if (found !== undefined) {
            return found;
        }
    }

    return name;
}
