import { useMessages, type CalendarDay } from '@mandor/i18n';

type HistoryDayRowProps = {
    day: string;
    near: CalendarDay['near'];
};

/** The day the sends under it left in. */
export function HistoryDayRow({ day, near }: HistoryDayRowProps) {
    const labels = useMessages('history');

    return (
        <div
            className="flex h-row min-w-0 items-center px-pad-panel text-xs text-text-secondary"
            data-part="history-day"
            role="presentation"
        >
            <span className="min-w-0 truncate">{near === null ? day : labels(near, { day })}</span>
        </div>
    );
}
