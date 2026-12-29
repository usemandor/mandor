/** A workspace with shared responses and the requests that call them. */
export const NOT_FOUND = [
    '# the one everybody answers',
    "status: '404'",
    'contentType: application/json',
    `body: '{"code": "not_found"}'`,
    '',
].join('\n');

export const CREATE = [
    '# made by hand',
    'kind: request',
    'name: Create order',
    'method: POST',
    'url: /orders',
    'examples:',
    '  - name: Created',
    "    status: '201'",
    '    contentType: ""',
    '    body: ""',
    '    request: {}',
    '  - $ref: NotFound',
    '  - $ref: Gone',
    '',
].join('\n');

export const RESPONSES = {
    'workspace.yaml': 'name: Shop\n',
    'collections/shop/collection.yaml': 'name: Shop\n',
    'collections/shop/create.yaml': CREATE,
    'collections/shop/get.yaml':
        'kind: request\nname: Get order\nmethod: GET\nurl: /orders\nexamples:\n  - $ref: NotFound\n',
    'models/models.yaml': 'order:\n  - NotFound.response.yaml\n',
    'models/NotFound.response.yaml': NOT_FOUND,
    'models/errors/folder.yaml': 'name: errors\n',
    'models/errors/Conflict.response.yaml': 'status: \'409\'\nschema: \'{"$ref": "Problem"}\'\n',
};
