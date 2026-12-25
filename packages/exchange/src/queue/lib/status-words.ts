import type { useMessages } from '@mandor/i18n';

import type { QueueStage, QueueView } from './queue-view.js';

type Words = ReturnType<typeof useMessages<'import'>>;

/** With the card away, the button says how far the queue has gone. */
function working(messages: Words, { done, total }: QueueView, hidden: boolean): string {
    return hidden ? messages('queue.workingCount', { done, total }) : messages('queue.working');
}

/** What the button of the status line says at each stage of the queue. */
export const STATUS_WORDS: Readonly<
    Record<QueueStage, (messages: Words, view: QueueView, hidden: boolean) => string>
> = {
    broken: (messages, { failed }) => messages('queue.failedCount', { count: failed }),
    finished: (messages) => messages('queue.done'),
    idle: working,
    working,
};
