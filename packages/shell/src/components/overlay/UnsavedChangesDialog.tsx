import type { ErrorCode } from '@mandor/ipc';
import { useMessages, useTranslator } from '@mandor/i18n';
import { SaveChangesDialog } from '@mandor/ui';
import { useState } from 'react';
import { useStore } from 'zustand';

import { fireAndForget } from '../../fire-and-forget.js';
import { useFailureToast } from '../../hooks/useFailureToast.js';
import type { TabSaveOutcome } from '../../tab/tab-kind-registry.js';
import { unsavedQuestion } from '../../tab/unsaved-question.js';

/**
 * The question unsaved work asks before it goes, in the words of whoever asks: a tab closing by
 * hand, or something mounted in one being replaced. Saving goes through the asker, and the work
 * goes once it is on disk; a save that is refused, or that breaks before it answers, says why as
 * a toast and keeps the work, with the rest of a closing of many left open. A save that asks
 * where, and that the person stays out of, keeps it and says nothing.
 * Letting the work go is a yes: whoever asked lets go of the draft.
 *
 * Mounted once by each app, inside its toast provider.
 */
export function UnsavedChangesDialog() {
    const messages = useMessages('shell');
    const translate = useTranslator();
    const notifyFailure = useFailureToast();
    const asking = useStore(unsavedQuestion, (state) => state.asking);
    const answer = useStore(unsavedQuestion, (state) => state.answer);
    const [saving, setSaving] = useState(false);
    const words = asking?.ask.words(translate);
    const save = asking?.ask.save;
    const saved = (outcome: TabSaveOutcome): void => {
        setSaving(false);

        if (outcome !== null && outcome !== 'kept') {
            notifyFailure(outcome);
        }

        answer(outcome === null);
    };

    return (
        // modal-policy: irreversible-confirmation
        <SaveChangesDialog
            cancelLabel={messages('unsavedCancel')}
            description={words?.body ?? ''}
            discardLabel={words?.discard ?? messages('unsavedDiscard')}
            onCancel={() => {
                answer(false);
            }}
            onDiscard={() => {
                answer(true);
            }}
            onSave={
                save === undefined
                    ? undefined
                    : () => {
                          setSaving(true);
                          fireAndForget(
                              save()
                                  .catch((): ErrorCode => 'unknown')
                                  .then(saved),
                          );
                      }
            }
            open={asking !== null}
            saveLabel={messages('unsavedSave')}
            saving={saving}
            title={words?.title ?? ''}
        />
    );
}
