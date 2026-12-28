import type { ConflictAuthor } from '@mandor/ipc';
import { useLanguage, useMessages } from '@mandor/i18n';
import { cn } from '@mandor/ui';

import { whenOf } from '../../lib/when-of.js';
import type { ClashSide } from '../../lib/flat-row.js';

type ConflictAuthorFactProps = {
    author: ConflictAuthor | undefined;
    side: ClashSide;
};

const UNNAMED: Readonly<Record<ClashSide, 'you' | 'incoming'>> = {
    ours: 'you',
    theirs: 'incoming',
};

/** Mine always reads «You»; the other side reads the name it was written under. */
const NAMES: Readonly<Record<ClashSide, (author?: ConflictAuthor) => string | undefined>> = {
    ours: () => undefined,
    theirs: (author) => author?.author,
};

const SWATCHES: Readonly<Record<ClashSide, string>> = {
    ours: 'bg-solid-info',
    theirs: 'bg-text-iris',
};

/** Whose a side is and when it was written, with the colour the file marks it in. */
export function ConflictAuthorFact({ author, side }: ConflictAuthorFactProps) {
    const messages = useMessages('conflicts');
    const language = useLanguage();
    const who = NAMES[side](author) ?? messages(UNNAMED[side]);

    return (
        <span className="flex min-w-0 items-center gap-gap-tight" data-part="conflict-author-fact">
            <span aria-hidden className={cn('size-2 shrink-0 rounded-sm', SWATCHES[side])} />
            <span className="truncate">
                {who}
                <AuthorWhen at={author?.at} language={language} />
            </span>
        </span>
    );
}

function AuthorWhen({ at, language }: { at: string | undefined; language: string }) {
    const messages = useMessages('conflicts');

    if (at === undefined) {
        return null;
    }

    const { key, time, day } = whenOf(at, new Date(), language);

    return `, ${messages(key, { time, day })}`;
}
