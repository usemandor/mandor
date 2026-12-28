import { useMessages } from '@mandor/i18n';
import type { UncheckedModel } from '@mandor/validate';

type NoteKey = 'modelMissingUnchecked' | 'modelUnusableUnchecked';

/** What is said of a model by why it was not judged by. */
const NOTES: Record<UncheckedModel['why'], NoteKey> = {
    missing: 'modelMissingUnchecked',
    unreadable: 'modelUnusableUnchecked',
    broken: 'modelUnusableUnchecked',
    draft: 'modelUnusableUnchecked',
};

/** Which models of a schema nothing was checked against; nothing when all of them were. */
export function useModelNote(unchecked: readonly UncheckedModel[]): string | undefined {
    const messages = useMessages('editor');

    if (unchecked.length === 0) {
        return undefined;
    }

    return unchecked.map(({ name, why }) => messages(NOTES[why], { name })).join(' · ');
}
