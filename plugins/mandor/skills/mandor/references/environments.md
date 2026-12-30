# Environments, variables, secrets

`{{name}}` in a url, header, body or auth takes its value from a variable at send time. A variable
nobody defines goes out as that literal text.

## Variable or literal

| Variable                                | Literal                     |
| --------------------------------------- | --------------------------- |
| host and base path: `{{baseUrl}}`       | paths, fixed headers        |
| anything that differs per environment   | example data of a body      |
| secrets, ids of a client                | what is the same everywhere |
| a value a test hands on (`{{orderId}}`) |                             |

**No url has a host written in it.** Export lists environments as servers from `baseUrl`.

## Where it lives

Strongest first: `variables` of a send or a script → `MANDOR_VAR_<NAME>` → folder → environment →
collection → globals.

Built in, one value per name within a send and a new one on the next; person, place and company
agree with each other: `{{$uuid}}`, `{{$timestamp}}`, `{{$isoTimestamp}}`, `{{$randomInt}}`,
`{{$randomBoolean}}`, `{{$randomHexColor}}`, `{{$randomAlphaNumeric}}`, `{{$randomPassword}}`,
`{{$randomFirstName}}`, `{{$randomLastName}}`, `{{$randomFullName}}`, `{{$randomUserName}}`,
`{{$randomEmail}}`, `{{$randomPhoneNumber}}`, `{{$randomCity}}`, `{{$randomStreetAddress}}`,
`{{$randomCountry}}`, `{{$randomCountryCode}}`, `{{$randomLatitude}}`, `{{$randomLongitude}}`,
`{{$randomCompanyName}}`, `{{$randomJobTitle}}`, `{{$randomProductName}}`, `{{$randomPrice}}`,
`{{$randomCurrencyCode}}`, `{{$randomUrl}}`, `{{$randomDomainName}}`, `{{$randomIP}}`,
`{{$randomIPV6}}`, `{{$randomUserAgent}}`, `{{$randomDatePast}}`, `{{$randomDateFuture}}`,
`{{$randomDateRecent}}`, `{{$randomLoremWord}}`, `{{$randomLoremSentence}}`,
`{{$randomLoremParagraph}}`.

| Level       | Use for                                                                |
| ----------- | ---------------------------------------------------------------------- |
| environment | per deploy: `baseUrl`, keys. One per deploy, same names in all of them |
| collection  | constants of one collection. Never secrets                             |
| globals     | shared by every workspace of the origin                                |

## Environments

```json list_environments
{ "workspace": "Shop" }
```

```json create_environment
{
    "workspace": "Shop",
    "name": "Staging",
    "variables": [
        { "name": "baseUrl", "value": "https://staging.example.com" },
        { "name": "clientId", "value": "shop-web" },
        { "name": "clientSecret", "secret": true }
    ]
}
```

`set` adds or changes by name; the others stay. `remove` takes names away.

```json update_environment
{
    "workspace": "Shop",
    "environment": "Staging",
    "expectedHash": "<hash of Staging>",
    "set": [{ "name": "currency", "value": "eur" }],
    "remove": ["clientId"]
}
```

A send with no `environment` uses the default one (`update_workspace`, `defaultEnvironment`). None
set: no variables from environments.

```json delete_environment
{ "workspace": "Shop", "environment": "Staging", "expectedHash": "<hash of Staging>" }
```

## Globals

```json get_globals
{ "origin": "Local", "app": "request" }
```

```json update_globals
{
    "origin": "Local",
    "app": "request",
    "expectedHash": "<hash of globals>",
    "set": [{ "name": "apiVersion", "value": "2" }]
}
```

## Secrets

Made by name only. The person types the value in the app; nobody reads it back.

```json create_environment fails
{
    "workspace": "Shop",
    "name": "Bad",
    "variables": [{ "name": "apiKey", "secret": true, "value": "abc" }]
}
```

```text
is secret: send its name without a value
```

- A variable already holding a value cannot be made secret by you: the history keeps the value. The
  person does it in the app, with a new value.
- Only the person takes a secret mark off.
- `delete_environment` or `import_document` refused because the file holds a value typed by hand for
  a secret: the person opens Mandor, which takes it out of the file; then again.
- You were given the value to work with (a test login): save the name alone and pass the value for
  that send or run, `"variables": { "password": "…" }`. Used, hidden in the answer, never saved.
- Otherwise, to send with a secret the person sets `MANDOR_VAR_<NAME>` where the server starts (`clientSecret`
  is `MANDOR_VAR_CLIENTSECRET`, `api-key` is `MANDOR_VAR_API_KEY`) and permission `test-secrets`.
  Without it the request carries `{{clientSecret}}` as text, usually a 401. Say that; never ask for
  the value.
- A send whose `variables` or script moves the host goes out without secrets; `secretsWithheld`
  names them and `secretsHint` says why each stayed. A secret handed in `variables` leaves only for a
  host an environment or a global names.
