/** The three levels of delivery, as a list offers them; the names are those of the messages. */
export const QOS_CHOICES: readonly {
    label: 'qosAtLeastOnce' | 'qosAtMostOnce' | 'qosExactlyOnce';
    value: string;
}[] = [
    { label: 'qosAtMostOnce', value: '0' },
    { label: 'qosAtLeastOnce', value: '1' },
    { label: 'qosExactlyOnce', value: '2' },
];

const LEVELS = [0, 1, 2] as const;

/** The level a choice of a list names; the lowest for what names none. */
export function qosChoiceOf(value: string): (typeof LEVELS)[number] {
    return LEVELS.find((level) => String(level) === value) ?? 0;
}
