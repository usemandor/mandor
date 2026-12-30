type EmptyKeysProps = { shortcut?: string | undefined };

/** The keys at the end of a line of an empty region, one cap each, all ending on the same edge. */
export function EmptyKeys({ shortcut }: EmptyKeysProps) {
    if (shortcut === undefined) {
        return null;
    }

    return (
        <span
            className="ms-auto flex items-center gap-gap-tight ps-gap-group"
            data-part="empty-keys"
        >
            {shortcut.split('+').map((key) => (
                <kbd
                    className="rounded-sm bg-surface-control px-gap-icon-text font-ui text-xs text-text-secondary"
                    key={key}
                >
                    {key}
                </kbd>
            ))}
        </span>
    );
}
