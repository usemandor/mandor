import { Button } from '../button/Button.js';

type PageNoMatchProps = {
    message: string;
    clearLabel: string;
    onClear: () => void;
};

/** The box that stands where the entries would when the filter leaves none, and the way back. */
export function PageNoMatch({ message, clearLabel, onClear }: PageNoMatchProps) {
    return (
        <div
            className="mt-3 flex flex-wrap items-center justify-between gap-gap-group rounded-panel border border-border-subtle p-4"
            data-part="page-no-match"
        >
            <p className="min-w-0 text-md text-text-secondary" role="status">
                {message}
            </p>
            <Button onClick={onClear}>{clearLabel}</Button>
        </div>
    );
}
