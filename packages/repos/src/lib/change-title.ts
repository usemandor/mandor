import type { useMessages } from '@mandor/i18n';
import type { ChangeTitle } from '@mandor/ipc';

type ChangesMessages = ReturnType<typeof useMessages<'changes'>>;

/** What an edit is told by its name alone: the name already says what it is. */
const NAMED_ALONE: ReadonlySet<string> = new Set(['request', 'connection']);

/** Several kinds: the two that weigh most, and how many things more. */
function listOf(
    messages: ChangesMessages,
    { what, count, also, more }: ChangeTitle & { also: NonNullable<ChangeTitle['also']> },
): string {
    const first = messages(`kind.${what ?? 'file'}`, { count });
    const second = messages(`kind.${also.what}`, { count: also.count });

    return more > 0
        ? messages('listed.more', { first, second, more })
        : messages('listed.two', { first, second });
}

function subjectOf(messages: ChangesMessages, title: ChangeTitle): string {
    const { what, name, count, verb, also } = title;
    const kind = what ?? 'thing';

    if (also !== null) {
        return listOf(messages, { ...title, also });
    }

    if (count > 1) {
        return messages(`kind.${kind}`, { count });
    }

    if (name === '') {
        return messages(`named.${kind}`);
    }

    if (verb === 'edit' && NAMED_ALONE.has(kind)) {
        return name;
    }

    // A sentence of its own: the name does not follow the kind in every language.
    return messages('listed.named', { kind: messages(`named.${kind}`), name });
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
