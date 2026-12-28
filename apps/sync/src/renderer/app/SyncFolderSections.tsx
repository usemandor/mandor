import { FolderSection, FolderSectionBody } from '@mandor/collections';
import { FolderDocs } from '@mandor/docs';
import { FolderVariables } from '@mandor/env';
import { useMessages } from '@mandor/i18n';
import {
    ArrowInboundIcon,
    BracesIcon,
    CodeIcon,
    HeadersIcon,
    KeyIcon,
    MarkdownIcon,
} from '@mandor/icons';

import {
    FolderAuthSection,
    FolderHeaders,
    FolderResponses,
    FolderScripts,
} from '../features/requests/index.js';

/**
 * The sections the tab of a collection or a folder shows in Mandor Request, in this order; the
 * menu of its row opens each one by its own line. Each body knows its group by the tab it is
 * drawn in.
 */
// Each app lists its own sections; the lines both lists open with are shared today and free to
// part.
// jscpd:ignore-start
export function SyncFolderSections() {
    const messages = useMessages('collections');
    const requests = useMessages('requests');

    return (
        <>
            <FolderSection icon={MarkdownIcon} id="docs" label={messages('folderDocs')}>
                <FolderSectionBody>
                    <FolderDocs />
                </FolderSectionBody>
            </FolderSection>
            <FolderSection icon={BracesIcon} id="variables" label={messages('folderVariables')}>
                <FolderSectionBody>
                    <FolderVariables />
                </FolderSectionBody>
            </FolderSection>
            <FolderSection icon={KeyIcon} id="auth" label={requests('folderAuthSection')}>
                <FolderSectionBody>
                    <FolderAuthSection />
                </FolderSectionBody>
            </FolderSection>
            <FolderSection icon={HeadersIcon} id="headers" label={requests('headers')}>
                <FolderSectionBody>
                    <FolderHeaders />
                </FolderSectionBody>
            </FolderSection>
            <FolderSection icon={CodeIcon} id="scripts" label={requests('scripts')}>
                <FolderSectionBody>
                    <FolderScripts />
                </FolderSectionBody>
            </FolderSection>
            <FolderSection
                icon={ArrowInboundIcon}
                id="responses"
                label={requests('folderResponses')}
            >
                <FolderSectionBody>
                    <FolderResponses />
                </FolderSectionBody>
            </FolderSection>
        </>
    );
}
// jscpd:ignore-end
