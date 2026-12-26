/** The document as JSON, for who asks for it: two spaces, keys in the order the document has them. */
export function documentJsonOf(document: unknown): string {
    return `${JSON.stringify(document, null, 2)}\n`;
}
