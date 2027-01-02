/** The clocks already built, one per shape and language: building one costs far more than using it. */
const CLOCKS = new Map<string, Intl.DateTimeFormat>();

const SECONDS: Intl.DateTimeFormatOptions = {
    hour: '2-digit',
    hourCycle: 'h23',
    minute: '2-digit',
    second: '2-digit',
};

const MILLIS: Intl.DateTimeFormatOptions = { ...SECONDS, fractionalSecondDigits: 3 };

function read(at: number, language: string, shape: Intl.DateTimeFormatOptions): string {
    const key = `${language} ${String(shape.fractionalSecondDigits ?? 0)}`;
    let clock = CLOCKS.get(key);

    if (clock === undefined) {
        clock = new Intl.DateTimeFormat(language, shape);
        CLOCKS.set(key, clock);
    }

    return clock.format(at);
}

/** The hour an event arrived at, to the second and on a 24 hour clock, so its column holds. */
export function formatArrival(at: number, language: string): string {
    return read(at, language, SECONDS);
}

/** The same moment to the millisecond, for the detail of one event. */
export function formatArrivalMillis(at: number, language: string): string {
    return read(at, language, MILLIS);
}
