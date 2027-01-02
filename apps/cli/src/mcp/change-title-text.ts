import type { ChangeTitle, UndoKind } from '@mandor/git';

type Kind = NonNullable<ChangeTitle['what']>;

/** One of a kind and several of it. */
const KINDS: Record<Kind, readonly [string, string]> = {
    workspace: ['workspace', 'workspaces'],
    collection: ['collection', 'collections'],
    folder: ['folder', 'folders'],
    request: ['item', 'items'],
    connection: ['connection', 'connections'],
    environment: ['environment', 'environments'],
    doc: ['doc', 'docs'],
    docFolder: ['docs folder', 'docs folders'],
    model: ['model', 'models'],
    modelFolder: ['model folder', 'model folders'],
    response: ['response', 'responses'],
    globals: ['globals', 'globals'],
    schema: ['GraphQL schema', 'GraphQL schemas'],
    definition: ['gRPC definition', 'gRPC definitions'],
    order: ['order', 'orders'],
    file: ['file', 'files'],
};

const VERBS: Record<ChangeTitle['verb'], string> = {
    create: 'Create',
    edit: 'Edit',
    delete: 'Delete',
    move: 'Move',
    mixed: 'Change',
    rename: 'Rename',
    empty: 'Empty',
};

/** A change that took another one back says so instead of what it wrote. */
const UNDONE: Record<UndoKind, string> = { restore: 'Restore', revert: 'Revert' };

/** What there is one set of, so a list says it with no number. */
const UNCOUNTED: ReadonlySet<Kind> = new Set(['globals', 'order']);

/** One kind as a list counts it: «1 folder», «17 items», «globals». */
function counted(what: Kind, count: number): string {
    const words = KINDS[what][count > 1 ? 1 : 0];

    return UNCOUNTED.has(what) ? words : `${String(count)} ${words}`;
}

/** Several kinds: the two that weigh most, and how many things more. */
function listText(
    what: Kind,
    { count, more }: ChangeTitle,
    also: NonNullable<ChangeTitle['also']>,
): string {
    const first = counted(what, count);
    const second = counted(also.what, also.count);

    return more > 0 ? `${first}, ${second} and ${String(more)} more` : `${first} and ${second}`;
}

function subjectText(title: ChangeTitle): string {
    const { what, name, count, also } = title;

    if (what === null) {
        return `${String(count)} things`;
    }

    if (also !== null) {
        return listText(what, title, also);
    }

    const [one, several] = KINDS[what];

    if (count > 1) {
        return `${String(count)} ${several}`;
    }

    return name === '' ? one : `${one} ${name}`;
}

/** The title of a change in words, made from what it changed and never from its message. */
export function changeTitleText(title: ChangeTitle): string {
    const verb = title.undoes === null ? VERBS[title.verb] : UNDONE[title.undoes];

    if (title.verb === 'empty') {
        return `${verb} the origin`;
    }

    if (title.from !== '' && title.undoes === null) {
        return `${verb} ${subjectText({ ...title, name: title.from })} to ${title.name}`;
    }

    return `${verb} ${subjectText(title)}`;
}
