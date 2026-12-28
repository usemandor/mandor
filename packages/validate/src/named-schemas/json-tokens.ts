import { createScanner } from 'jsonc-parser';

/** One thing written in a JSON text, spaces apart: its stretch. */
export type JsonToken = { from: number; to: number; comment: 'line' | 'block' | undefined };

/** The mark a comment starts with, and which one it opens. */
const COMMENTS = [
    { mark: '//', comment: 'line' },
    { mark: '/*', comment: 'block' },
] as const;

/** Everything written in a text, in order; what is half written is a token too. */
export function jsonTokensOf(text: string): JsonToken[] {
    const scanner = createScanner(text, false);
    const tokens: JsonToken[] = [];

    while (scanner.getPosition() < text.length) {
        scanner.scan();

        const from = scanner.getTokenOffset();
        const to = from + scanner.getTokenLength();
        const written = text.slice(from, to);

        if (written.trim() !== '') {
            const opened = COMMENTS.find(({ mark }) => written.startsWith(mark));

            tokens.push({ from, to, comment: opened?.comment });
        }
    }

    return tokens;
}

/** Whether an offset stands inside a token; a line comment holds its end too. */
function holds({ from, to, comment }: JsonToken, offset: number): boolean {
    return offset > from && (offset < to || (offset === to && comment === 'line'));
}

/**
 * The nearest place to an offset where text can be written without cutting a token in two:
 * the offset itself, the end of the word it stands in, or the start of a line comment.
 */
export function boundaryAt(text: string, offset: number): number {
    const inside = jsonTokensOf(text).find((token) => holds(token, offset));

    if (inside === undefined) {
        return offset;
    }

    if (inside.comment === 'line') {
        return inside.from;
    }

    return inside.to;
}

/** The one value a text holds, comments apart; nothing when it holds none or more. */
export function soleValueOf(text: string): JsonToken | undefined {
    const values = jsonTokensOf(text).filter(({ comment }) => comment === undefined);

    return values.length === 1 ? values[0] : undefined;
}
