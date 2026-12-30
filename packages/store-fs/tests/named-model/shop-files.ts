/** A workspace that calls the model `Order` from every place a schema is written. */
const CALL = '{"$ref": "Order"}';

export const REQUEST = [
    '# made by hand',
    'kind: request',
    'name: Create order',
    'body: \'{"$ref": "Order"}\'',
    'bodySchema: |-',
    '  {',
    '    // the order itself',
    '    "$ref": "Order",',
    '    "description": "Order"',
    '  }',
    'headers:',
    '  - name: X-Order',
    `    schema: '${CALL}'`,
    '  - name: X-Other',
    `    schema: '{"$ref": "Other"}'`,
    'examples:',
    '  - name: Created',
    `    schema: '${CALL}'`,
    '    request:',
    '      query:',
    `        - schema: '${CALL}'`,
    'responseSchemas:',
    `  "404": '${CALL}'`,
    '',
].join('\n');

export const FILES = {
    'collections/shop/collection.yaml': [
        'name: Shop',
        'headers:',
        '  - name: X-Shop',
        `    schema: '${CALL}'`,
        '',
    ].join('\n'),
    'collections/shop/create.yaml': REQUEST,
    'collections/shop/graph.yaml': 'kind: graphql\nname: Graph\nschema: order\n',
    'collections/shop/Loose copy.yaml': `schema: '${CALL}'\n`,
    'collections/shop/broken.yaml': `schema: ["$ref"\n`,
    'connections/chat.yaml': `name: Chat\nheaders:\n  - key: X-Chat\n    schema: '${CALL}'\n`,
    'models/models.yaml': 'order:\n  - Order.model.yaml\n  - Cart.model.yaml\n',
    'models/Order.model.yaml': `schema: |\n  {"properties": {"parent": ${CALL}}}\n`,
    'models/Cart.model.yaml': `# a cart\nschema: |\n  {"items": ${CALL}}\n`,
};
