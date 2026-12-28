import type { RequestLine } from '@mandor/schema';
import { mapPathPlaceholders } from '@mandor/vars';

/**
 * The path for a document that writes its parameters in braces: a `:name` that a row names is one
 * of them, and any other stays the text it was.
 */
export function bracedPathOf(url: string, rows: readonly RequestLine[]): string {
    return mapPathPlaceholders(url, (name, placeholder) =>
        rows.some(({ key }) => key === name) ? `{${name}}` : placeholder,
    );
}
