import { isDocName, MODELS_ORDER_FILE } from '@mandor/schema';

import { FOLDER_FILE } from '../collection/collection-path.js';
import { nameOfYaml } from '../disk/name-of-yaml.js';
import { titleOfDoc } from '../doc/doc-parts.js';
import { entityOfPath, type FileEntity } from './entity-of-path.js';

type Area = FileEntity['area'];
type EntityOf<A extends Area> = Extract<FileEntity, { area: A }>;

function nameOfComponent(text: string, entity: { name: string }): string {
    return [MODELS_ORDER_FILE, FOLDER_FILE].includes(entity.name) ? nameOfYaml(text) : entity.name;
}

/** Where the visible name of each kind of file is: in its yaml, or in the front matter of a doc. */
const NAME_IN_TEXT: { [A in Area]: (text: string, entity: EntityOf<A>) => string } = {
    repo: (text) => nameOfYaml(text),
    // The file carries no name of its own: it is the one of its kind in the origin.
    globals: () => 'Globals',
    workspace: (text) => nameOfYaml(text),
    collections: (text) => nameOfYaml(text),
    // The other file of the docs is the yaml of a level.
    doc: (text, entity) =>
        isDocName(entity.name) ? titleOfDoc(text, entity.name) : nameOfYaml(text),
    // A model is called like its file; the other files of the models are the yaml of a level.
    model: nameOfComponent,
    response: nameOfComponent,
    environment: (text) => nameOfYaml(text),
    connection: (text) => nameOfYaml(text),
    'graphql-schema': (text) => nameOfYaml(text),
    'grpc-definition': (text) => nameOfYaml(text),
};

function nameBy<A extends Area>(area: A, entity: EntityOf<A>, text: string): string {
    return NAME_IN_TEXT[area](text, entity);
}

/**
 * The name a person knows a file of the repo by, read from its text: the one it carries, never a
 * piece of its path. `path` is relative to the root with forward slashes, the way git and the
 * watcher name it. A file with no name, or that is no entity, has `''`: so has the SDL of a
 * schema, which is not yaml and could read as one that names something.
 */
export function nameInText(path: string, text: string): string {
    const entity = entityOfPath(path);

    return entity === null || path.endsWith('.graphql') ? '' : nameBy(entity.area, entity, text);
}
