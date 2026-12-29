import type { useMessages } from '@mandor/i18n';
import type { ChangeTitle } from '@mandor/ipc';

type ChangesMessages = ReturnType<typeof useMessages<'changes'>>;

/** What an edit is told by its name alone: the name already says what it is. */
const NAMED_ALONE: ReadonlySet<string> = new Set(['request', 'connection']);

/** What there is one set of, so a list says it with no number. */
const UNCOUNTED: ReadonlySet<string> = new Set(['globals', 'order']);

type Kind = NonNullable<ChangeTitle['what']>;

/** One kind as a list counts it: «1 folder», «17 requests», «globals». */
function counted(messages: ChangesMessages, kind: Kind, count: number): string {
    const words = messages(`kind.${kind}`, { count });

    return count > 1 || UNCOUNTED.has(kind) ? words : messages('listed.one', { what: words });
}

/** Several kinds: the two that weigh most, and how many things more. */
function listOf(
    messages: ChangesMessages,
    { what, count, also, more }: ChangeTitle & { also: NonNullable<ChangeTitle['also']> },
): string {
    const first = counted(messages, what ?? 'file', count);
    const second = counted(messages, also.what, also.count);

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

    const words = messages(`kind.${kind}`, { count: Math.max(count, 1) });

    if (count > 1 || name === '') {
        return words;
    }

    if (verb === 'edit' && NAMED_ALONE.has(kind)) {
        return name;
    }

    return `${words} ${name}`;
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
