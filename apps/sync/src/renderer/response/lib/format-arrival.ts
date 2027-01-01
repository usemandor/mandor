/** The clocks already built, one per language: building one costs far more than using it. */
const CLOCKS = new Map<string, Intl.DateTimeFormat>();

/** The hour an event arrived at, to the second and on a 24 hour clock, so its column holds. */
export function formatArrival(at: number, language: string): string {
    let clock = CLOCKS.get(language);

    if (clock === undefined) {
        clock = new Intl.DateTimeFormat(language, {
            hour: '2-digit',
            hourCycle: 'h23',
            minute: '2-digit',
            second: '2-digit',
        });
        CLOCKS.set(language, clock);
    }

    return clock.format(at);
}
