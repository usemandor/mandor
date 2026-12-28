type ProgressLineProps = {
    label: string;
    /** How much of the whole has gone, from 0 to 1. */
    value: number;
    /** Green when what goes by is work that gets done, not merely time that passes. */
    tone?: 'success';
};

/** How far a long piece of work has gone, as a thin gray line across what tells of it. */
export function ProgressLine({ label, value, tone }: ProgressLineProps) {
    return (
        <progress
            aria-label={label}
            data-part="progress-line"
            data-tone={tone}
            max={1}
            value={value}
        />
    );
}
