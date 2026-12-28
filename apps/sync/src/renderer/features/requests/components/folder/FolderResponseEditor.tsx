import { useResourceSection } from '@mandor/shell';

import { useSchemaTab } from '../../hooks/useSchemaTab.js';
import { responseKeyed } from '../../lib/folder-responses.js';
import { ExampleResponse } from '../examples/ExampleResponse.js';
import { useFolderResponsesView } from './folder-responses-context.js';

/** The answer of the group in sight, written as the answer of an example of a request is. */
export function FolderResponseEditor() {
    const { edit, resource, responses, selected = '' } = useFolderResponsesView();
    const [section, setSection] = useResourceSection(resource, 'schema', 'folder-response-section');
    const response = responseKeyed(responses, selected);
    const owner = `${resource}#response:${selected}`;
    const schema = useSchemaTab(owner, {
        body: response?.body ?? '',
        onSchema: (text) => {
            if (response !== undefined) {
                edit({ ...response, schema: text });
            }
        },
        schema: response?.schema,
    });

    if (response === undefined) {
        return null;
    }

    return (
        <ExampleResponse
            example={response}
            modelKey={owner}
            onChange={edit}
            onSection={setSection}
            schema={schema}
            section={section}
        />
    );
}
