type HistoryNothingProps = {
    children: string;
};

/** What a section of a send says when the send had nothing for it. */
export function HistoryNothing({ children }: HistoryNothingProps) {
    return (
        <p
            className="min-w-0 px-pad-panel py-pad-control text-sm text-text-secondary"
            data-part="history-nothing"
        >
            {children}
        </p>
    );
}
