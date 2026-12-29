import { inkRef } from '../../lib/ink-ref.js';

/** A piece of a line of code, in the colour it wears. */
export type CodeSpan = {
    color: string;
    text: string;
};

type CodeSampleProps = {
    lines: readonly (readonly CodeSpan[])[];
};

/**
 * A few numbered lines of code in colours handed to it, to show what a theme looks like. It is a
 * picture and not an editor, so it is left unread.
 */
export function CodeSample({ lines }: CodeSampleProps) {
    return (
        <div
            aria-hidden
            className="overflow-hidden py-2 font-mono text-xs leading-4.5"
            data-part="code-sample"
            dir="ltr"
        >
            {lines.map((spans, at) => (
                <div className="flex items-center" key={at}>
                    <span className="w-9 shrink-0 pe-3 text-end text-text-secondary">{at + 1}</span>
                    <span className="whitespace-pre">
                        {spans.map((span, piece) => (
                            <span data-ink="text" key={piece} ref={inkRef(span.color)}>
                                {span.text}
                            </span>
                        ))}
                    </span>
                </div>
            ))}
        </div>
    );
}
