import { useMessages } from '@mandor/i18n';
import { isApplePlatform, shortcutLabel } from '@mandor/shell';
import { EmptyActions, EmptyHint, EmptyState } from '@mandor/ui';

/**
 * The tab before anything was compared: what it is for and the three steps that fill it. It
 * has no button of its own, because sending is the button of the bar and the key of the panel.
 */
export function ExampleDiffEmpty() {
    const labels = useMessages('requests');
    const sendKey = shortcutLabel('$mod+Enter', isApplePlatform());

    return (
        <EmptyState
            description={labels('exampleUncheckedHint')}
            icon="compare"
            title={labels('exampleUnchecked')}
        >
            <EmptyActions>
                <EmptyHint icon="send" shortcut={sendKey}>
                    {labels('exampleStepSend')}
                </EmptyHint>
                <EmptyHint icon="compare">{labels('exampleStepReview')}</EmptyHint>
                <EmptyHint icon="check">{labels('exampleStepAccept')}</EmptyHint>
            </EmptyActions>
        </EmptyState>
    );
}
