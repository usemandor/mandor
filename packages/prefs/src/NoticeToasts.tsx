import { useMessages } from '@mandor/i18n';
import { recordNotice, useShellStore } from '@mandor/shell';
import { ToastProvider, useToast, type ToastPosition } from '@mandor/ui';
import { useEffect, useRef, type PropsWithChildren } from 'react';

import { usePreferences } from './preferences-context.js';

/** The corners a notice can stand in, by what the preference stores: nothing else is a corner. */
const POSITION_OF_VALUE: Readonly<Record<string, ToastPosition>> = {
    'bottom-left': 'bottom-left',
    'bottom-right': 'bottom-right',
    'top-left': 'top-left',
    'top-right': 'top-right',
};

/**
 * The notices of a window: in the corner the reader chose, quiet while the record of them is open,
 * and every one of them told to that record. It stands inside the direction of the window because
 * its words need the language.
 */
export function NoticeToasts({ children }: PropsWithChildren) {
    const { values } = usePreferences();
    const message = useMessages('shell');
    const held = useShellStore((state) => state.noticesOpen);
    const position = POSITION_OF_VALUE[values['notices.position']] ?? 'bottom-right';

    return (
        <ToastProvider
            held={held}
            messages={{
                close: message('toastClose'),
                label: message('toastLabel'),
                region: message('toastRegion'),
            }}
            onNotify={recordNotice}
            position={position}
        >
            <NoticeSample position={position} />
            {children}
        </ToastProvider>
    );
}

type NoticeSampleProps = { position: ToastPosition };

/** Shows where the notices went when the corner is changed; opening the window says nothing. */
function NoticeSample({ position }: NoticeSampleProps) {
    const message = useMessages('preferences');
    const { dismiss, notify } = useToast();
    const shownAt = useRef(position);
    const sample = useRef('');

    useEffect(() => {
        if (shownAt.current === position) {
            return;
        }

        shownAt.current = position;
        // The sample of the corner before leaves: two corners tried are not two notices.
        dismiss(sample.current);
        sample.current = notify({ title: message('noticePositionSample'), tone: 'info' });
    }, [dismiss, message, notify, position]);

    return null;
}
