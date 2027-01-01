/** The words of anything thrown. */
export function wordsOfThrown(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}
