/** What kind of answer turned a stream down: each one asks something else of the person. */
export type SseRefusal =
    'no-content' | 'not-stream' | 'redirected' | 'rejected' | 'unauthorized' | 'unreadable';
