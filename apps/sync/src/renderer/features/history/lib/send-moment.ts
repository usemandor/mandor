import { calendarDayOf, type Language } from '@mandor/i18n';

import { formatSentTime } from './format-sent-time.js';

/** When a send left, in the pieces the words of the detail put together. */
export type SendMoment = {
    key: 'sentToday' | 'sentYesterday' | 'sentOn';
    day: string;
    time: string;
};

const NAMED_DAYS = { today: 'sentToday', yesterday: 'sentYesterday' } as const;

export function sendMomentOf(sentAt: string, now: Date, language: Language): SendMoment {
    const { near, text } = calendarDayOf(new Date(sentAt), now, language);

    return {
        day: text,
        key: near === null ? 'sentOn' : NAMED_DAYS[near],
        time: formatSentTime(sentAt, language),
    };
}
