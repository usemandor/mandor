/** One header as it travels: its name and its value, neither trimmed. */
export type StompHeader = readonly [name: string, value: string];

export type StompFrame = {
    command: string;
    /** In the order they travel, repeats kept: the first of a name is the one that counts. */
    headers: readonly StompHeader[];
    body: Uint8Array;
};

/** The value of a header: the first one written under that name. */
export function headerOf(frame: Pick<StompFrame, 'headers'>, name: string): string | undefined {
    return frame.headers.find(([each]) => each === name)?.[1];
}
