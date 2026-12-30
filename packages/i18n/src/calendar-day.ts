/** A day of the calendar in the zone of the person, and how near it is to now. */
export type CalendarDay = {
    near: 'today' | 'yesterday' | null;
    /** The moment the day began: two moments of one day share it. */
    start: number;
    /** Day and month, with the year only when it is not this one. */
    text: string;
};

const NEAR = ['today', 'yesterday'] as const;

const DAY = 86_400_000;

/** A list asks once per entry, and each formatter built holds native memory until collected. */
const FORMATS = new Map<string, Intl.DateTimeFormat>();

function dayFormat(language: string, year: 'numeric' | undefined): Intl.DateTimeFormat {
    const key = `${language} ${String(year)}`;
    let format = FORMATS.get(key);

    if (format === undefined) {
        format = new Intl.DateTimeFormat(language, { day: 'numeric', month: 'long', year });
        FORMATS.set(key, format);
    }

    return format;
}

function startOfDay(date: Date): number {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** The day of a moment, for a list that reads as a log under the names of its days. */
export function calendarDayOf(at: Date, now: Date, language: string): CalendarDay {
    const start = startOfDay(at);
    const year = at.getFullYear() === now.getFullYear() ? undefined : 'numeric';

    return {
        near: NEAR[Math.round((startOfDay(now) - start) / DAY)] ?? null,
        start,
        text: dayFormat(language, year).format(at),
    };
}
