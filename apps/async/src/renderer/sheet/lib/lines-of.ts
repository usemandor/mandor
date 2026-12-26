/** The lines a body asks room for, counted from the text alone: nothing on screen is measured. */
export function linesOf(body: string): number {
    return body === '' ? 0 : body.split('\n').length;
}
