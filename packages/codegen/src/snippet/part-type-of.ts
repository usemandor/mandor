import type { SnippetFormField } from './snippet-request.js';

/** The type a field names for its part, on one line as it is sent; none when it names nothing. */
export function partTypeOf({ contentType }: SnippetFormField): string | undefined {
    const type = contentType?.trim() ?? '';

    return type === '' ? undefined : type.replaceAll('\r', '%0D').replaceAll('\n', '%0A');
}
