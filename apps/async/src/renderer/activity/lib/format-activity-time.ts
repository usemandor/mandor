/** The formats already built, one per shape and language: building one costs far more than using it. */
const FORMATS = new Map<string, Intl.DateTimeFormat>();

const CLOCK: Intl.DateTimeFormatOptions = {
    hour: '2-digit',
    hourCycle: 'h23',
    minute: '2-digit',
    second: '2-digit',
};

const SHAPES = {
    time: CLOCK,
    millis: { ...CLOCK, fractionalSecondDigits: 3 },
    date: {
        ...CLOCK,
        day: 'numeric',
        fractionalSecondDigits: 3,
        month: 'short',
        year: 'numeric',
    },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;

function formatted(at: number, language: string, shape: keyof typeof SHAPES): string {
    const key = `${shape} ${language}`;
    let format = FORMATS.get(key);

    if (format === undefined) {
        format = new Intl.DateTimeFormat(language, SHAPES[shape]);
        FORMATS.set(key, format);
    }

    return format.format(at);
}

/**
 * Timeline rows show hours, minutes and seconds in the way the language writes them, fixed at 24
 * hours so an afternoon never turns into a PM that moves the column.
 */
export function formatActivityTime(at: number, language: string): string {
    return formatted(at, language, 'time');
}

/** The same moment to the millisecond, for the detail of one entry. */
export function formatActivityMillis(at: number, language: string): string {
    return formatted(at, language, 'millis');
}

/** The whole moment, day included, to the millisecond. */
export function formatActivityDate(at: number, language: string): string {
    return formatted(at, language, 'date');
}
