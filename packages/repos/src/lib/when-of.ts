/** When a side was written, in the pieces the words of the page put together. */
export type When = { key: 'todayAt' | 'yesterdayAt' | 'onDayAt'; time: string; day: string };

const NAMED_DAYS: Readonly<Record<number, When['key']>> = { 0: 'todayAt', 1: 'yesterdayAt' };

const DAY = 86_400_000;

function startOfDay(date: Date): number {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

export function whenOf(at: string, now: Date, language: string): When {
    const date = new Date(at);
    const daysAgo = Math.round((startOfDay(now) - startOfDay(date)) / DAY);

    return {
        key: NAMED_DAYS[daysAgo] ?? 'onDayAt',
        time: new Intl.DateTimeFormat(language, { timeStyle: 'short' }).format(date),
        day: new Intl.DateTimeFormat(language, { dateStyle: 'medium' }).format(date),
    };
}
