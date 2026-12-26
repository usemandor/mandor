type ProgressLineProps = {
    label: string;
    /** How much of the whole has gone, from 0 to 1. */
    value: number;
};

/** How far a long piece of work has gone, as a thin gray line across what tells of it. */
export function ProgressLine({ label, value }: ProgressLineProps) {
    return <progress aria-label={label} data-part="progress-line" max={1} value={value} />;
}
