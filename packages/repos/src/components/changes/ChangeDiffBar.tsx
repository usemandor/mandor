import { useMessages } from '@mandor/i18n';
import type { ChangeDetail, ChangeFile } from '@mandor/ipc';
import { useStore } from 'zustand';

import { useTakeBack } from '../../hooks/useTakeBack.js';
import { useViewedOrigin } from '../../hooks/useViewedOrigin.js';
import { wayOfFile } from '../../lib/change-way.js';
import { changesPageStore, takenKey } from '../../lib/changes-page-store.js';
import { ViewOption } from '../view/ViewOption.js';
import { ViewSwitch } from '../view/ViewSwitch.js';
import { ChangeMark } from './ChangeMark.js';
import { ChangeWayBack } from './ChangeWayBack.js';

type ChangeDiffBarProps = { change: ChangeDetail; file: ChangeFile; at: number };

/** Which file is compared, the two ways of looking at it and the way back from it. */
export function ChangeDiffBar({ change, file, at }: ChangeDiffBarProps) {
    const messages = useMessages('changes');
    const view = useStore(changesPageStore, (state) => state.view);

    return (
        <div
            className="flex min-w-0 shrink-0 flex-wrap items-center gap-gap-control border-b border-border-subtle px-pad-panel py-1"
            data-part="change-diff-bar"
        >
            <ChangeMark mark={file.mark} />
            <span className="flex min-w-0 flex-1 basis-40 items-baseline gap-gap-control">
                <h2 className="min-w-0 truncate text-sm font-semibold text-text-primary">
                    {file.name === '' ? messages('unnamed') : file.name}
                </h2>
                <span className="shrink-0 text-xs text-text-secondary">
                    {messages(`mark.${file.mark}`)}
                </span>
            </span>
            <ViewSwitch label={messages('viewLabel')}>
                <ViewOption
                    onPress={() => {
                        changesPageStore.getState().setView('parts');
                    }}
                    pressed={view === 'parts'}
                >
                    {messages('viewParts')}
                </ViewOption>
                <ViewOption
                    onPress={() => {
                        changesPageStore.getState().setView('text');
                    }}
                    pressed={view === 'text'}
                >
                    {messages('viewText')}
                </ViewOption>
            </ViewSwitch>
            <FileWayBack at={at} change={change} file={file} />
        </div>
    );
}

/** Of a change of one file, the header already gives the way back. */
function FileWayBack({ change, file, at }: ChangeDiffBarProps) {
    const messages = useMessages('changes');
    const origin = useViewedOrigin();
    const takeBack = useTakeBack(origin.id);
    const taken = useStore(changesPageStore, (state) =>
        state.taken.some((each) => each === change.id || each === takenKey(change.id, at)),
    );
    const way = wayOfFile(file);

    if (change.title.undoes !== null || change.files.length < 2) {
        return null;
    }

    return (
        <ChangeWayBack
            onPress={() => {
                takeBack(change.id, at);
            }}
            taken={taken}
            way={way}
        >
            {messages(way)}
        </ChangeWayBack>
    );
}
