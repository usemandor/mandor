import type { LocalFile, RequestBody, RequestFormField } from '@mandor/schema';

/** What a body names of files: the ids of its file fields, and the paths written in them. */
export type FilesNamed = { ids: string[]; paths: string[] };

type Named = { local?: LocalFile | undefined; value: string };

function namedOf(body: RequestBody): readonly Named[] {
    if (body.type === 'binary') {
        return [{ local: body.local, value: body.file }];
    }

    return 'fields' in body ? body.fields.filter(isFileField) : [];
}

/** Only a multipart field has a kind: the pairs of a url-encoded body name no file. */
function isFileField(field: object): field is RequestFormField {
    return 'kind' in field && field.kind === 'file';
}

export function filesNamedBy(body: RequestBody): FilesNamed {
    const named = namedOf(body);

    return {
        ids: named.flatMap(({ local }) => (local === undefined ? [] : [local.id])),
        paths: named.flatMap(({ value }) => (value === '' ? [] : [value])),
    };
}
