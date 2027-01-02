import { NumberInput, SettingRow } from '@mandor/ui';

type GrpcNumberRowProps = {
    help: string;
    label: string;
    unit: string;
    value: number;
    min: number;
    max?: number | undefined;
    onNumber: (value: number) => void;
};

/** A setting of a call that is a number with its unit. */
export function GrpcNumberRow({
    help,
    label,
    max,
    min,
    onNumber,
    unit,
    value,
}: GrpcNumberRowProps) {
    return (
        <SettingRow help={help} label={label}>
            <NumberInput
                label={label}
                max={max}
                min={min}
                onNumber={onNumber}
                unit={unit}
                value={value}
            />
        </SettingRow>
    );
}
