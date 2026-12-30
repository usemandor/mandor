/** The first line of what a model says of itself, without the marks of a heading. */
export function modelSummary(description: string | undefined): string | undefined {
    const line = description?.trim().split('\n', 1)[0]?.replace(/^#+/, '').trim();

    return line === '' ? undefined : line;
}
