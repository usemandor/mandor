import { useMessages } from '@mandor/i18n';
import { fireAndForget } from '@mandor/shell';
import { Button, Dialog, DialogBody, DialogFooter, SettingRow, Switch } from '@mandor/ui';
import { useEffect, useEffectEvent, type ReactNode } from 'react';

import { ChoiceTree } from '../../../choice/components/tree/ChoiceTree.js';
import { useChoiceView } from '../../../choice/hooks/useChoiceView.js';
import type { ExportFlow } from '../../hooks/useExportFlow.js';
import { ExportFormatMenu, type ExportChoices } from './ExportFormatMenu.js';
import { ExportMissingModels } from './ExportMissingModels.js';

type ExportDialogProps = {
    flow: ExportFlow;
    /** The formats the app writes: the menu offers them. */
    formats: ExportChoices;
};

/**
 * The whole export in one sheet, the one of the import seen in a mirror: the format and the filter
 * in a band, the tree of what leaves under it, and the one button that hands what is marked to the
 * dialog of the system. Escape clears the filter before it closes anything.
 */
export function ExportDialog({ flow, formats }: ExportDialogProps): ReactNode {
    const messages = useMessages('export');
    const view = useChoiceView(flow.top);
    const leave = useEffectEvent(flow.leave);

    // However the dialog goes, main is told: this owns the whole life of the dialog.
    useEffect(
        () => () => {
            leave();
        },
        [],
    );

    return (
        // modal-policy: short-config-form — named, chosen from, and only where it goes left.
        <Dialog
            closeLabel={messages('close')}
            onEscape={() => {
                view.setNeedle('');

                return view.needle !== '';
            }}
            onOpenChange={(next) => {
                if (!next) {
                    flow.close();
                }
            }}
            open
            title={messages('title')}
        >
            <DialogBody>
                <div className="flex min-h-0 flex-1 flex-col" data-part="export-dialog">
                    <ChoiceTree
                        chosen={flow.chosen}
                        label={messages('tree')}
                        loading={flow.reading}
                        onChange={flow.choose}
                        view={view}
                    >
                        <ExportFormats flow={flow} formats={formats} />
                    </ChoiceTree>
                    <ExportMissingModels missing={flow.missing} />
                    <ExportMissingModels missing={flow.missingResponses} of="responses" />
                    <ExportVariables flow={flow} />
                </div>
            </DialogBody>
            <DialogFooter>
                <Button
                    data-first-focus=""
                    loading={flow.writing}
                    onClick={flow.save}
                    variant="primary"
                >
                    {messages('export')}
                </Button>
            </DialogFooter>
        </Dialog>
    );
}

function ExportFormats({
    flow,
    formats,
}: {
    flow: ExportDialogProps['flow'];
    formats: ExportDialogProps['formats'];
}) {
    if (formats.length <= 1) {
        return null;
    }

    return (
        <ExportFormatMenu
            formats={formats}
            onChange={(format) => {
                fireAndForget(flow.setFormat(format));
            }}
            value={flow.format}
        />
    );
}

/** The one choice of how the file is written; what may leave is the tree's. */
function ExportVariables({ flow }: { flow: ExportDialogProps['flow'] }) {
    const messages = useMessages('export');

    return (
        <div className="shrink-0 pt-pad-control" data-part="export-variables">
            <SettingRow help={messages('variablesHelp')} label={messages('variables')}>
                <Switch
                    checked={flow.resolve}
                    label={messages('variables')}
                    onCheckedChange={flow.setResolve}
                />
            </SettingRow>
        </div>
    );
}
