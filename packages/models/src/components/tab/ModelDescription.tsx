import { useMessages } from '@mandor/i18n';
import { DescriptionContext, useTab } from '@mandor/shell';
import type { PropsWithChildren } from 'react';

import { useModelText } from '../../hooks/useModelText.js';

/** Gives the description of the model to whatever draws one. */
export function ModelDescription({ children }: PropsWithChildren) {
    const messages = useMessages('models');
    const { resource } = useTab();
    const { text, write } = useModelText(resource);

    if (text === undefined) {
        return null;
    }

    return (
        <DescriptionContext
            value={{
                label: messages('description'),
                modelKey: `${resource}#doc`,
                onChange: (description) => {
                    write({ description });
                },
                value: text.description,
            }}
        >
            {children}
        </DescriptionContext>
    );
}
