import { useLanguage, useMessages } from '@mandor/i18n';
import type { ChangeDetail } from '@mandor/ipc';
import { ChangePointIcon } from '@mandor/icons';
import { Card } from '@mandor/ui';
import { useStore } from 'zustand';

import { useTakeBack } from '../../hooks/useTakeBack.js';
import { useViewedOrigin } from '../../hooks/useViewedOrigin.js';
import { changeTitleOf } from '../../lib/change-title.js';
import { wayOfChange } from '../../lib/change-way.js';
import { momentOf } from '../../lib/change-when.js';
import { changesPageStore } from '../../lib/changes-page-store.js';
import { ChangeAuthor } from './ChangeAuthor.js';
import { ChangeWayBack } from './ChangeWayBack.js';

/** How much of the id of a change tells it apart to the eye. */
const SHORT_ID = 7;

type ChangeHeaderProps = { change: ChangeDetail };

/** What the change did, who made it and when, and the way back from all of it. */
export function ChangeHeader({ change }: ChangeHeaderProps) {
    const messages = useMessages('changes');
    const language = useLanguage();
    const origin = useViewedOrigin();
    const { key, time, day } = momentOf(change.at, new Date(), language);
    const title = changeTitleOf(messages, change.title, origin.name);

    return (
        <Card aria-label={title} size="content">
            <header
                className="flex min-w-0 flex-wrap items-center gap-gap-control p-pad-panel"
                data-part="change-header"
            >
                <div className="flex min-w-0 flex-1 basis-60 flex-col gap-gap-tight">
                    <h1 className="truncate text-md font-semibold text-text-primary">{title}</h1>
                    <div className="flex min-w-0 flex-wrap items-center gap-x-gap-group text-xs text-text-secondary">
                        <span className="flex min-w-0 items-center gap-gap-tight">
                            <ChangeAuthor author={change.author} mine={change.mine} />
                            <span className="shrink-0">{messages(key, { time, day })}</span>
                        </span>
                        <span className="flex items-center gap-gap-tight font-mono">
                            <ChangePointIcon size="sm" />
                            {change.id.slice(0, SHORT_ID)}
                        </span>
                        <span>{messages('files', { count: change.files.length })}</span>
                        <LineCounts added={change.added} removed={change.removed} />
                    </div>
                </div>
                <WholeWayBack change={change} />
            </header>
        </Card>
    );
}

function LineCounts({ added, removed }: { added: number; removed: number }) {
    const messages = useMessages('changes');

    return (
        <span className="flex items-center gap-gap-control font-mono tabular-nums">
            <span
                aria-label={messages('addedLines', { count: added })}
                className="text-text-success"
                role="img"
            >
                +{added}
            </span>
            <span
                aria-label={messages('removedLines', { count: removed })}
                className="text-text-error"
                role="img"
            >
                −{removed}
            </span>
        </span>
    );
}

/** A change that took another one back is not offered to be taken back from here. */
function WholeWayBack({ change }: { change: ChangeDetail }) {
    const messages = useMessages('changes');
    const origin = useViewedOrigin();
    const takeBack = useTakeBack(origin.id);
    const taken = useStore(changesPageStore, (state) => state.taken.includes(change.id));
    const way = wayOfChange(change.title);
    const several = change.files.length > 1;

    if (change.title.undoes !== null || change.files.length === 0) {
        return null;
    }

    return (
        <ChangeWayBack
            onPress={() => {
                takeBack(change.id);
            }}
            taken={taken}
            way={way}
        >
            {messages(several ? WHOLE[way] : way)}
        </ChangeWayBack>
    );
}

const WHOLE = { restore: 'restoreAll', revert: 'revertAll' } as const;
