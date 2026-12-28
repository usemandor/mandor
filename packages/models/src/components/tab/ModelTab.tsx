import { useMessages } from '@mandor/i18n';
import { fireAndForget, useTab } from '@mandor/shell';
import { Card, SplitHalf, SplitPane, useRemembered } from '@mandor/ui';
import { useEffect, type PropsWithChildren } from 'react';

import { loadModelText } from '../../lib/load-model-text.js';
import { ModelReadingSide } from './ModelReadingSide.js';
import { ModelTextSide } from './ModelTextSide.js';

/** A model on two cards: what a person writes of it, and what is read of it. */
export function ModelTab({ children }: PropsWithChildren) {
    const messages = useMessages('models');
    const { resource } = useTab();
    const [split, setSplit] = useRemembered('model-split', 55);

    useEffect(() => {
        fireAndForget(loadModelText(resource));
    }, [resource]);

    return (
        <div className="flex h-full min-h-0 min-w-0 flex-col" data-part="model-tab">
            <SplitPane
                className="min-h-0 flex-1"
                direction="fit"
                gap="gutter"
                label={messages('resizeSplit')}
                onValueChange={setSplit}
                value={split}
            >
                <SplitHalf className="h-full min-h-0">
                    <Card aria-label={messages('textSide')}>
                        <ModelTextSide>{children}</ModelTextSide>
                    </Card>
                </SplitHalf>
                <SplitHalf className="h-full min-h-0">
                    <Card aria-label={messages('readingSide')}>
                        <ModelReadingSide />
                    </Card>
                </SplitHalf>
            </SplitPane>
        </div>
    );
}
