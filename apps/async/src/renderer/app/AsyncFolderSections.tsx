import { FolderSection, FolderSectionBody } from '@mandor/collections';
import { FolderDocs } from '@mandor/docs';
import { useMessages } from '@mandor/i18n';
import { BracesIcon, MarkdownIcon } from '@mandor/icons';

import { ConnectionFolderVariables } from '../features/connections/index.js';

/**
 * The sections the tab of a collection or a folder shows in Mandor Realtime, in this order; the
 * menu of its row opens each one by its own line. Each body knows its group by the tab it is
 * drawn in.
 */
// Each app lists its own sections; the lines both lists open with are shared today and free to
// part.
// jscpd:ignore-start
export function AsyncFolderSections() {
    const messages = useMessages('collections');

    return (
        <>
            <FolderSection icon={MarkdownIcon} id="docs" label={messages('folderDocs')}>
                <FolderSectionBody>
                    <FolderDocs />
                </FolderSectionBody>
            </FolderSection>
            <FolderSection icon={BracesIcon} id="variables" label={messages('folderVariables')}>
                <FolderSectionBody>
                    <ConnectionFolderVariables />
                </FolderSectionBody>
            </FolderSection>
        </>
    );
}
// jscpd:ignore-end
