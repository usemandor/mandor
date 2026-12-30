import { TabBody, TabIndicator, TabKind } from '@mandor/shell';
import type { PropsWithChildren } from 'react';

import { MODELS_SECTION_ID } from './components/sidebar/ModelsSection.js';
import { ModelTab } from './components/tab/ModelTab.js';
import { ModelTabMark } from './components/tab/ModelTabMark.js';
import { ModelUseContext, type ModelUseActions } from './model-use-actions.js';
import {
    isModelListed,
    modelTabTitle,
    releaseModelText,
    subscribeModelTitles,
} from './model-tab-kinds.js';

type ModelTabKindProps = PropsWithChildren<ModelUseActions>;

/**
 * The model tab kind. What draws its description is written inside it, and the app says how to
 * open what uses a model.
 */
export function ModelTabKind({ children, ...actions }: ModelTabKindProps) {
    return (
        <TabKind
            closable
            icon="model"
            id="model"
            present={isModelListed}
            release={releaseModelText}
            section={MODELS_SECTION_ID}
            subscribeTitles={subscribeModelTitles}
            title={modelTabTitle}
        >
            <TabIndicator>
                <ModelTabMark />
            </TabIndicator>
            <TabBody>
                <ModelUseContext value={actions}>
                    <ModelTab>{children}</ModelTab>
                </ModelUseContext>
            </TabBody>
        </TabKind>
    );
}
