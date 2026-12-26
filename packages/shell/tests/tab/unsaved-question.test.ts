import { afterEach, describe, expect, it } from 'vitest';

import { tabPreferences } from '../../src/tab/tab-preferences.js';
import {
    askBeforeLosing,
    type UnsavedAsk,
    unsavedQuestion,
} from '../../src/tab/unsaved-question.js';

const ASK: UnsavedAsk = { words: () => ({ body: 'Body', title: 'Title' }) };

afterEach(() => {
    unsavedQuestion.setState({ asking: null });
    tabPreferences.setState(tabPreferences.getInitialState());
});

describe('the question about unsaved work (unsaved-question)', () => {
    it('holds what was asked until it is answered, and hands the answer back', async () => {
        const answer = unsavedQuestion.getState().ask(ASK);

        expect(unsavedQuestion.getState().asking?.ask).toBe(ASK);

        unsavedQuestion.getState().answer(true);

        await expect(answer).resolves.toBe(true);
        expect(unsavedQuestion.getState().asking).toBeNull();
    });

    it('keeps the work when the answer is to stay', async () => {
        const answer = unsavedQuestion.getState().ask(ASK);

        unsavedQuestion.getState().answer(false);

        await expect(answer).resolves.toBe(false);
    });

    /** One dialog: a question nobody can see any more must not wait for ever. */
    it('answers the older question with a no when another is asked over it', async () => {
        const older = unsavedQuestion.getState().ask(ASK);
        const newer = unsavedQuestion.getState().ask(ASK);

        await expect(older).resolves.toBe(false);

        unsavedQuestion.getState().answer(true);

        await expect(newer).resolves.toBe(true);
    });

    it('takes an answer nobody asked for as nothing', () => {
        unsavedQuestion.getState().answer(true);

        expect(unsavedQuestion.getState().asking).toBeNull();
    });

    it('lets the work go without asking once the person turned the question off', async () => {
        tabPreferences.setState({ askUnsaved: false });

        await expect(askBeforeLosing(ASK)).resolves.toBe(true);
        expect(unsavedQuestion.getState().asking).toBeNull();
    });
});
