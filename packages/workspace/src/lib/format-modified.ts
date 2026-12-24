import type { Language } from '@mandor/i18n';

/**
 * The date of one workspace as the table reads it, short and in the language the window speaks:
 * the time when it changed today, the day when it was this year, and the year only when it was
 * not — a date that repeats in every row what the rows already share says nothing.
 */
export function formatModified(when: string | null, language: Language): string {
    if (when === null) {
        return NEVER_TOUCHED;
    }

    const date = new Date(when);

    return new Intl.DateTimeFormat(language, partsOf(date, new Date())).format(date);
}

function partsOf(date: Date, now: Date): Intl.DateTimeFormatOptions {
    if (date.toDateString() === now.toDateString()) {
        return { hour: 'numeric', minute: '2-digit' };
    }

    if (date.getFullYear() === now.getFullYear()) {
        return { day: 'numeric', month: 'short' };
    }

    return { day: 'numeric', month: 'short', year: 'numeric' };
}

const NEVER_TOUCHED = '—';
