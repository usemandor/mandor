/**
 * Why nobody knows of a request: the line went before the answer, after these words of the server
 * when it said any. They may speak of another request, so they refuse none.
 */
export function lineLostMessage(said: string | undefined): string {
    const lost = 'the line went before the answer';

    return said === undefined || said === '' ? lost : `${lost}, after the server said: ${said}`;
}
