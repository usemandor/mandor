import { z } from 'zod';

import { WORKSPACE_SCHEMA_ID } from './bundle-format.js';
import { workspaceDocumentSchema } from './workspace-document-schema.js';

const TITLE = 'Mandor workspace file';

const DESCRIPTION =
    'A workspace of Mandor Request or Mandor Realtime in one file, as the apps export it and ' +
    'import it. A key this schema does not list is ignored by the apps, not refused. Rules about ' +
    'a value that a schema cannot say (the name of a doc, the url of a connection, the order of ' +
    'the waits of a retry) are checked by the apps and by "mandor validate". So is this one: ' +
    'the id of an environment, of a connection and of a GraphQL schema, and the name of a doc ' +
    'or of a model, are each unique in their list, without telling upper from lower case, ' +
    'because each names a file and a file system does not. A file that repeats one validates ' +
    'against this schema, and the apps refuse it, naming the value. Its patterns are ' +
    'regular expressions of ECMA-262 read with the u flag, as Ajv 8 and the editors read them; ' +
    'Draft 7 asks for ECMA-262 and not for the flag. The id of an entity takes letters of any ' +
    'script by their Unicode class (\\p{Ll} and the like), which a validator that reads patterns ' +
    'without the flag, or in another dialect of regular expression, has to translate.';

/**
 * The contract of the workspace file as a JSON Schema of Draft 7, written from the schema the
 * reader checks with and never by hand: what this refuses, the reader refuses. The rules of a
 * value that a schema cannot say only the reader checks, and the description says so. It is the
 * view of what a person writes (a key with a default may be left out), and the folders that hang
 * from folders are definitions its references point at, so it is one document with no other
 * file. A part of the contract JSON Schema cannot represent fails here, which is the signal to
 * change the schema of the reader.
 */
export function workspaceJsonSchema(): Record<string, unknown> {
    const { $schema, ...contract } = z.toJSONSchema(workspaceDocumentSchema, {
        io: 'input',
        target: 'draft-07',
    });

    return {
        $schema,
        $id: WORKSPACE_SCHEMA_ID,
        title: TITLE,
        description: DESCRIPTION,
        ...contract,
    };
}

/** The text of the schema as it is published: four spaces, and a line break at the end. */
export function workspaceJsonSchemaText(): string {
    return `${JSON.stringify(workspaceJsonSchema(), null, 4)}\n`;
}
