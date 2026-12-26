/** As much of a Socket.IO message as says its event. */
type Addressed = { name: string; event?: string | undefined };

/** The event a Socket.IO message is emitted as: its own, or else its name. */
export function eventOfMessage({ name, event }: Addressed): string {
    return ownEventOf({ name, event }) ?? name;
}

/**
 * The event a message has to keep: none when it was left blank or says what the name already
 * says, so that renaming such a message renames what it emits.
 */
export function ownEventOf({ name, event }: Addressed): string | undefined {
    return event === undefined || event.trim() === '' || event === name ? undefined : event;
}
