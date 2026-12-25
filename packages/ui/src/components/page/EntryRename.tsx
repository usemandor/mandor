import { InlineNameInput } from '../input/InlineNameInput.js';

type EntryRenameProps = {
    label: string;
    value: string;
    /** Answers whether the name was worth keeping; the line stays otherwise. */
    onCommit: (name: string) => boolean;
    onCancel: () => void;
};

/** The name of an entry being rewritten, on the line the name stands on. */
export function EntryRename({ label, value, onCommit, onCancel }: EntryRenameProps) {
    return (
        <span className="flex min-w-0 items-center text-md font-semibold" data-part="entry-rename">
            <InlineNameInput label={label} onCancel={onCancel} onCommit={onCommit} value={value} />
        </span>
    );
}
