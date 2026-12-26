# Documentation

Two places. **Descriptions** sit on the thing they describe. **Docs** are markdown pages of the
workspace. Both go into the exported OpenAPI or AsyncAPI. Write both.

## What goes where

| Where                                              | Write                                                               |
| -------------------------------------------------- | ------------------------------------------------------------------- |
| Docs (the workspace has no description of its own) | Getting started and guides                                          |
| Collection description                             | what the API is, auth, conventions (ids, dates, money), error shape |
| Folder description                                 | the resource: what it is, its states and how they change            |
| Request description                                | what it does, rules, side effects, when it answers each error       |
| `description` of a line                            | what that param or header means, unit, allowed values               |
| Example `name`                                     | the case: "Created", "Out of stock"                                 |
| Connection description                             | what flows, in which direction, how to subscribe                    |
| Message or operation                               | when to send it, what answers                                       |

Write what the code or the contract says. Do not invent limits or rules; unknown: ask or leave out.
No secret values. Do not repeat what the fields already show (method, url, param names).

## Docs

**Getting started**, always. A reader with nothing makes the first call by following it:

1. What the API does, two lines.
2. Base url per environment.
3. How to get credentials, how to send them.
4. First call, step by step, with what comes back.
5. Errors: shape, common statuses.
6. Where to go next: the guides.

**Guides**, one per thing a reader has to do over more than one call, or has to understand:
"Checkout flow", "Pagination", "Retries", "Webhooks", "Realtime events".

`title` names it, `text` is markdown without front matter and without the title repeated.

```json create_doc
{
    "workspace": "Shop",
    "title": "Checkout flow",
    "text": "1. **Create order** answers `pending`.\n2. Pay it within 30 minutes.\n3. **Get order** shows `paid`.\n\n| Status | Means |\n| --- | --- |\n| pending | not paid |\n| paid | done |"
}
```

```json list_docs
{ "workspace": "Shop" }
```

Read, then write. `name` is the file `list_docs` gives.

```json get_doc
{ "workspace": "Shop", "name": "<name of Checkout flow>" }
```

```json update_doc
{
    "workspace": "Shop",
    "name": "<name of Checkout flow>",
    "expectedHash": "<hash of Checkout flow>",
    "text": "1. **Create order** answers `pending`.\n2. Pay it within 30 minutes, or it is removed.\n3. **Get order** shows `paid`."
}
```

`delete_doc` takes the same `workspace`, `name`, `expectedHash`.

## Descriptions

Set them when you create. Change one later:

```json get_folder
{ "id": "<id of Shop API>" }
```

```json update_folder
{
    "id": "<id of Shop API>",
    "expectedHash": "<hash of Shop API>",
    "description": "Orders of the shop.\n\n- Ids are strings.\n- Amounts are in cents.\n- Errors answer `{ \"error\": \"…\" }`."
}
```

## In the export

Collection description → description of the document, then the docs as sections. `docs: ["Getting
started", "Checkout flow"]` of `export_document` picks them and their order.
