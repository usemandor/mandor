type DiffTextProps = {
    text: string;
    /** The span that differs from the line it is compared with: from, and up to but not including. */
    mark?: readonly [number, number] | undefined;
};

/** The text of a compared line as it was written, with what differs highlighted. */
export function DiffText({ text, mark }: DiffTextProps) {
    const [from, to] = mark ?? [0, 0];

    return (
        <span
            className="min-w-0 flex-1 break-words whitespace-pre-wrap select-text"
            data-part="diff-text"
        >
            {text.slice(0, from)}
            <DiffMark text={text.slice(from, to)} />
            {text.slice(to)}
        </span>
    );
}

/** The highlight itself, in the colour of the side the line belongs to. */
function DiffMark({ text }: { text: string }) {
    if (text === '') {
        return null;
    }

    return <mark className="rounded-sm text-inherit">{text}</mark>;
}
