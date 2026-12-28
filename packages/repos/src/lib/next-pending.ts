/** The file after the one answered that still waits, going around; none when nothing waits. */
export function nextPending(
    known: readonly { id: string }[],
    open: readonly { id: string }[],
    answered: string,
): string | undefined {
    const waiting = new Set(open.map((summary) => summary.id).filter((id) => id !== answered));
    const at = known.findIndex((summary) => summary.id === answered);
    const around = [...known.slice(at + 1), ...known.slice(0, at + 1)];

    return around.find((summary) => waiting.has(summary.id))?.id;
}
