import { fireAndForget } from '@mandor/shell';
import { useEffect } from 'react';
import { useStore } from 'zustand';

import { loadResponse } from '../lib/load-response.js';
import { scheduleResponseWrite } from '../lib/pending-response-write.js';
import { tidyAnswer, type ResponseAnswer } from '../lib/response-answer.js';
import { modelsStore } from '../models-store.js';

type ResponseAnswerHandle = {
    /** Nothing until the file has been read. */
    answer: ResponseAnswer | undefined;
    write: (next: ResponseAnswer) => void;
};

/** What the shared response of a tab answers, and how it is written. */
export function useResponseAnswer(resource: string): ResponseAnswerHandle {
    const answer = useStore(modelsStore, (state) => state.answers[resource]);

    useEffect(() => {
        fireAndForget(loadResponse(resource));
    }, [resource]);

    return {
        answer,
        write: (next) => {
            scheduleResponseWrite(resource, tidyAnswer(next), (code) => {
                modelsStore.getState().setError(code);
            });
        },
    };
}
