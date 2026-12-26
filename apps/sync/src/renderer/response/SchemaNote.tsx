type SchemaNoteProps = {
    children: string | undefined;
};

/** What a schema tab says over the text: why nothing was set against it. */
export function SchemaNote({ children }: SchemaNoteProps) {
    if (children === undefined) {
        return null;
    }

    return (
        <p
            className="shrink-0 px-pad-panel pb-gap-control text-xs text-text-error"
            data-part="schema-note"
        >
            {children}
        </p>
    );
}
