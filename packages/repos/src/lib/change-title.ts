import type { useMessages } from '@mandor/i18n';
import type { ChangeTitle } from '@mandor/ipc';

type ChangesMessages = ReturnType<typeof useMessages<'changes'>>;

/** What an edit is told by its name alone: the name already says what it is. */
const NAMED_ALONE: ReadonlySet<string> = new Set(['request', 'connection']);

function subjectOf(messages: ChangesMessages, { what, name, count, verb }: ChangeTitle): string {
    const kind = what ?? 'thing';
    const counted = messages(`kind.${kind}`, { count: Math.max(count, 1) });

    if (count > 1 || name === '') {
        return counted;
    }

    if (verb === 'edit' && NAMED_ALONE.has(kind)) {
        return name;
    }

    return `${counted} ${name}`;
}

/** The title of a change in the words of the window, made from what it changed. */
export function changeTitleOf(
    messages: ChangesMessages,
    title: ChangeTitle,
    origin: string,
): string {
    const verb = title.undoes ?? title.verb;

    if (title.verb === 'empty') {
        return messages(`verb.${verb}`, { what: origin });
    }

    if (title.from !== '' && title.undoes === null) {
        return messages('verb.rename', { from: title.from, to: title.name });
    }

    return messages(`verb.${verb}`, { what: subjectOf(messages, title) });
}
