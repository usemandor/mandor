import { StatusDot } from '@mandor/ui';

type FiledCopyMarkProps = { copy: boolean; label: string };

/** Says on the row of a file that repeats the name of another why it does not open. */
export function FiledCopyMark({ copy, label }: FiledCopyMarkProps) {
    if (!copy) {
        return null;
    }

    return <StatusDot label={label} state="warning" />;
}
