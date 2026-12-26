# Origins and workspaces

An **origin** is where workspaces live. `Local` is always there: this machine only. Any other is a
git repository the person shares; Mandor syncs it. Each app has its own origins.

Tree: origin → workspace. One workspace = one project = one app.

## Use what exists

```json list_origins
{}
```

```json list_workspaces
{}
```

Person names no place: `Local`. Never create a second workspace of the same project: reuse it.

## Add an origin

Person gives a place: a url (`https://`, `ssh://`, `user@host:path`, `file://`) or the folder of a
**bare** repository. It must be empty or written by Mandor. It uses the git sign-in the machine has.

```json add_origin
{ "app": "request", "name": "Shop team", "url": "/path/to/shop-api.git" }
```

```json create_workspace
{ "origin": "Shop team", "app": "request", "name": "Shop mirror" }
```

Person wants a new shared folder and gives an empty path: `git init --bare <folder>`, then
`add_origin` with it.

**A folder of code is not an origin.** Git refuses what is sent into a working copy:

```json add_origin fails
{ "app": "request", "name": "Code", "url": "/path/to/shop-code" }
```

```text
That folder is a working copy
```

Give the url of the remote that copy pushes to, or a bare repository. Ask which.

| Refusal                     | Do                                                      |
| --------------------------- | ------------------------------------------------------- |
| url has a password or token | ask for the url without it; the machine signs in by git |
| git cannot sign in          | the person adds the origin in the app                   |
| not empty, not Mandor's     | ask for another repository; never clean it              |
| there is no folder          | check the path with the person                          |
| Mandor has no origin yet    | the person opens the app once                           |

Server started with `--repo` or `--origin` serves only that: no list, no add.

## Workspaces

`create_workspace`, `update_workspace` (name, `auth`, `defaultEnvironment`), `delete_workspace`.
Delete only on request: the name written again.

```json delete_workspace
{ "workspace": "Shop mirror", "confirmName": "Shop mirror" }
```
