import type { Language } from '@mandor/i18n';

/** The sentence a date is said in, and the date as that sentence takes it. */
export type ModifiedLabel = {
    key: 'modifiedToday' | 'modifiedOn';
    date: string;
};

/**
 * The date of one workspace as the page reads it, short and in the language the window speaks:
 * the time when it changed today, the day when it was this year, and the year only when it was
 * not — a date that repeats in every row what the rows already share says nothing.
 */
export function formatModified(when: string, language: Language): ModifiedLabel {
    const date = new Date(when);
    const now = new Date();

    if (date.toDateString() === now.toDateString()) {
        return {
            key: 'modifiedToday',
            date: said(date, language, { hour: 'numeric', minute: '2-digit' }),
        };
    }

    const day: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' };
    const thisYear = date.getFullYear() === now.getFullYear();

    return {
        key: 'modifiedOn',
        date: said(date, language, thisYear ? day : { ...day, year: 'numeric' }),
    };
}

function said(date: Date, language: Language, parts: Intl.DateTimeFormatOptions): string {
    return new Intl.DateTimeFormat(language, parts).format(date);
}
