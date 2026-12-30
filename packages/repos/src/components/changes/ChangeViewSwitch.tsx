import { useMessages } from '@mandor/i18n';
import { useStore } from 'zustand';

import { changesPageStore } from '../../lib/changes-page-store.js';
import { ViewOption } from '../view/ViewOption.js';
import { ViewSwitch } from '../view/ViewSwitch.js';

/** The two ways of looking at a difference: by parts, or as the text of the file. */
export function ChangeViewSwitch() {
    const messages = useMessages('changes');
    const view = useStore(changesPageStore, (state) => state.view);

    return (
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
    );
}
