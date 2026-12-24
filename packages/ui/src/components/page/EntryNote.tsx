type EntryNoteProps = {
    children: string;
};

/** The line under the name of an entry: what it holds or where it lives. */
export function EntryNote({ children }: EntryNoteProps) {
    return (
        <span
            className="truncate text-sm text-text-secondary"
            data-part="entry-note"
            title={children}
        >
            {children}
        </span>
    );
}
