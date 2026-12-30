# Models

A model is a JSON Schema with a name, kept by the workspace. Any schema of that workspace calls it
by the name alone: `{"$ref": "Order"}`. That is the `bodySchema` of a request, the `schema` of a
header, a param, an example or a message, and another model. A type used twice is a model: define
it once and call it.

- A name is unique in the workspace, in whatever folder: letters, digits, `.`, `_` and `-`, never a
  dot first. Moving a model never breaks a call.
- `$ref` with `#/$defs/Name` still means a definition of that same schema, not a model.

## Make them

A folder or a model of a folder goes by its id or by its address, `Payments/_models/Errores`, as a
doc does under `_docs`.

Before you name one, `list_models`: a name already there may hold another shape, as the `Error` of
two APIs. Read it with `get_model`; a different shape takes a name of its own.

One call for all of them: the types of an API go together and may call each other in any order.
`schema` is the JSON Schema itself; its text is taken too.

```json create_models
{
    "workspace": "Shop",
    "models": [
        {
            "name": "Money",
            "schema": {
                "type": "object",
                "required": ["amount"],
                "properties": { "amount": { "type": "number" } }
            },
            "description": "An amount of the currency of the shop."
        },
        {
            "name": "Line",
            "schema": { "type": "object", "properties": { "price": { "$ref": "Money" } } }
        }
    ]
}
```

Read `missingModels` in the answer of any write: a name no model has, with `similar` when one
resembles it. It is saved all the same, and nothing is judged by that call until the name is right.
`schemaErrors` says a schema that does not read, and `uncheckedModels` a model it calls that
cannot judge it. Each schema answers only for what it writes itself, so fix a mistake where
`schemaErrors` tells it: whoever calls that model is then fine.

## Read and change

```json list_models
{ "workspace": "Shop" }
```

```json get_model
{ "workspace": "Shop", "name": "Money" }
```

`usedByCount` says how many places call it and `usedBy` lists the first 20: send `allUses` only
when you need every one. `get_item` of a request names in `models` the ones it calls: read
each with `get_model` only if you need its shape.

```json update_model
{
    "workspace": "Shop",
    "name": "Money",
    "expectedHash": "<hash of Money>",
    "newName": "Amount"
}
```

`newName` rewrites every schema that calls it (`renamed` says how many). Scripts are left as they
are: `review` names those that still write the old name, so fix them. It lists the first 20 of
`reviewCount`; `allUses` lists every one.

With a new `schema`, `brokenExamples` lists the examples, bodies and payloads that met it before
and do not now (first 20 of `brokenExamplesCount`, each with its request or message, where and
the fields): fix each one, or the schema.

```json get_model
{ "workspace": "Shop", "name": "Line" }
```

```json delete_model
{ "workspace": "Shop", "name": "Line", "expectedHash": "<hash of Line>" }
```

One in use is deleted all the same, and `usedBy` says where the calls to it were left, the first
20 of `usedByCount` unless `allUses` is sent.

## Folders

As the docs: `list_models` answers them nested in their folders, with the `id` of the top,
`<workspace id>/_models`: below, `<id of Shop>`. `create_folder` makes one under it,
`create_models` takes `folder` (of the call or of each model), `move_node` moves and orders,
`delete_folder` takes an empty one.

```json list_models
{ "workspace": "Shop" }
```

```json create_folder
{ "parent": "<id of Shop>", "name": "Billing types" }
```

```json get_model
{ "workspace": "Shop", "name": "Amount" }
```

```json move_node
{ "id": "<id of Amount>", "parent": "<id of Billing types>" }
```

## Check

`mandor validate <origin folder>` (the `folder` that `list_origins` gives) names every `$ref` to a
model or shared response that is not there, with its place, and every example that does not meet
its schema; `--strict` makes them fail.
