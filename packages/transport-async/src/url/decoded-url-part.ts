/** A part of an address without its escapes; a `%` that escapes nothing is the character it is. */
export function decodedUrlPart(text: string): string {
    try {
        return decodeURIComponent(text);
    } catch {
        return text;
    }
}
