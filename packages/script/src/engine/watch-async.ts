import { parse, type AnyNode, type Program, type Token } from 'acorn';
import { full } from 'acorn-walk';
import MagicString from 'magic-string';

/** The global of the guest that watches the promise of an `async` function of the script. */
export const WATCH_NAME = '__mandorWatch';

const OPENING = `${WATCH_NAME}((async () => `;

const CLOSING = ')())';

/** The keyword of JavaScript, which a method writes outside of its function. */
const KEYWORD = 'async';

type FunctionNode = Extract<
    AnyNode,
    { type: 'ArrowFunctionExpression' | 'FunctionDeclaration' | 'FunctionExpression' }
>;

type Parsed = { program: Program; tokens: Token[] };

function parsedOf(source: string): Parsed | undefined {
    const tokens: Token[] = [];

    try {
        const program = parse(source, {
            allowAwaitOutsideFunction: true,
            allowReturnOutsideFunction: true,
            ecmaVersion: 'latest',
            onToken: tokens,
        });

        return { program, tokens };
    } catch {
        return undefined;
    }
}

function isAsync(node: AnyNode): node is FunctionNode {
    return 'async' in node && node.async && !node.generator;
}

/**
 * The `async` functions of the script, each with where its keyword is looked for: that of a
 * method is written before its name, outside of its function.
 */
function asyncFunctions(program: Program): Map<FunctionNode, number> {
    const found = new Map<FunctionNode, number>();
    const methods = new Map<AnyNode, number>();

    full(program, (node: AnyNode) => {
        if (isAsync(node)) {
            found.set(node, node.start);
        }

        const method =
            node.type === 'MethodDefinition' || (node.type === 'Property' && node.method);

        if (method) {
            methods.set(node.value, node.start);
        }
    });

    for (const node of found.keys()) {
        found.set(node, methods.get(node) ?? node.start);
    }

    return found;
}

function removeKeyword(text: MagicString, tokens: readonly Token[], from: number): void {
    const keywords = tokens.filter(
        (token) => token.start >= from && text.original.slice(token.start, token.end) === KEYWORD,
    );

    for (const { start, end } of keywords.slice(0, 1)) {
        text.remove(start, end);
    }
}

/**
 * The body of the function, run by an `async` arrow inside it, which keeps its `this`, its
 * `arguments` and its `super`. An arrow with no braces is opened after its `=>`, so the brackets
 * around its expression stay inside.
 */
function watchBody(text: MagicString, tokens: readonly Token[], node: FunctionNode): void {
    const { body, end } = node;

    if (body.type === 'BlockStatement') {
        text.appendRight(body.start + 1, `return ${OPENING}{`);
        text.appendLeft(body.end - 1, `}${CLOSING};`);

        return;
    }

    const arrows = tokens.filter((token) => token.end <= body.start && token.type.label === '=>');

    for (const arrow of arrows.slice(-1)) {
        text.appendRight(arrow.end, ` ${OPENING}`);
        text.appendLeft(end, CLOSING);
    }
}

/**
 * The script with the promise of each `async` function handed to the guest to watch: the engine
 * makes it where nothing sees it, so a rejection nobody waits for would be lost. No line is added
 * or taken, so the line of an error is still the one the person wrote. A script that does not
 * parse, or would not once written so, goes as it is.
 */
export function watchAsync(source: string): string {
    const parsed = source.includes('async') ? parsedOf(source) : undefined;

    if (parsed === undefined) {
        return source;
    }

    const text = new MagicString(source);
    const { program, tokens } = parsed;

    for (const [node, from] of asyncFunctions(program)) {
        removeKeyword(text, tokens, from);
        watchBody(text, tokens, node);
    }

    const written = text.toString();

    return parsedOf(written) === undefined ? source : written;
}
