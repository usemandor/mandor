/**
 * Whether a header goes past ASCII and still holds in a byte per character, the way the app
 * writes it: `é` leaves as E9. Past U+00FF the app refuses to send, so no code is told how.
 */
export function goesAsLatin1(text: string): boolean {
    return /[\u0080-\u00ff]/.test(text) && !/[\u0100-\uffff]/.test(text);
}
