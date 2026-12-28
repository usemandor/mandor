# Contributing

Thanks for looking. This file covers how the code is laid out, which gates a change has to pass
and the rules those gates hold. Everything here is checked by a machine: if it is written down,
CI refuses what breaks it.

## Before your first pull request

- The code is licensed under the [GNU Affero General Public License v3.0 only](LICENSE), and so
  is what you contribute.
- Contributions need the [Contributor License Agreement](CLA.md), signed once: the CLA Assistant
  bot asks on your first pull request. You keep the copyright of your work; the agreement lets the
  project relicense it in the future.
- The names and logos are not covered by the code license: see [TRADEMARKS.md](TRADEMARKS.md).
- Vulnerabilities are reported privately, as [SECURITY.md](SECURITY.md) describes, never in an
  issue.
- Everyone follows the [code of conduct](CODE_OF_CONDUCT.md).

## Getting started

Node 26 or newer, npm 11 or newer, and Docker with a Linux engine for the gates. Line endings are
LF; versions in every `package.json` are exact.

```bash
npm ci --foreground-scripts
```

```bash
npm run dev:async
```

```bash
npm run dev:sync
```

`--foreground-scripts` matters: without it the two apps download Electron at the same time and
collide. Coding agents: `npm run skills:link` links the standards in [`skills/`](skills/README.md)
for Claude Code and Codex.

## Gates

Tests and gates run in Docker, never on the host. Each `ci:*` builds an image from the working
tree, uncommitted changes included.

| Gate              | Command                                  | When                                           |
| ----------------- | ---------------------------------------- | ---------------------------------------------- |
| tests of a file   | `npm run ci:test -- <paths>`             | red and green of each change                   |
| check             | `npm run ci:check -- <paths>`            | after a coherent block of edits                |
| verify            | `npm run ci:verify`                      | before asking for review                       |
| full rehearsal    | `npm run ci:local`                       | QA, verify and the end-to-end of both apps     |
| installers        | `npm run ci:installers`                  | changes to packaging                           |
| generated sources | `i18n` · `tokens` · `icons` · `contract` | after changing their source; commit the output |

- `ci:check` formats a throwaway copy: run `npx prettier --write <paths>` on the host first.
- `npm run contract` writes the published contract of the workspace file: the JSON Schema, the
  examples and the sums of the revision in `packages/interop-formats/contract/workspace/`. A
  revision that is published (listed in `PUBLISHED_CONTRACT_REVISIONS`) is not edited: a change
  is a new revision, and a test compares each of its files with its `SHA256SUMS`, whose own sha256
  the test pins. Its examples
  stay the ones it went out with; only an open revision follows the conformance sample.
- `verify` = format → generated sources up to date → design → guards → plans → lint →
  dependency boundaries → unused code and dependencies → duplicated code → types → tests → coverage → build.
  A step that fails does not stop the rest: the last line names every one there is to fix, so fix
  them together and run again only the tests they can affect.
  Tests run DOM and runtime integration projects without coverage, then the pure packages' own
  tests with V8 coverage and the same package thresholds, in a Node whose optimizing compilers
  are off: optimized code does not count calls, so a hot function would drop out of a later
  snapshot and the number would depend on which files its worker ran first
  (`tools/workspace/coverage-node-flags.mjs`). That run is slower, so a test that compares its
  own elapsed time with a number passes the number through `timeBudget`, which stretches it in
  that run only (`tools/workspace/coverage-clock.mjs`). Runtime integration tests cannot supply
  coverage missing from a pure package. `npm run test:node` still runs every Node project; Windows runs them in two parts.
- Touching a `package.json` or the lockfile reinstalls inside the image: minutes. Group edits.
- A pull request to `main` runs the quick half of the gates in GitHub Actions, on Linux:
  `verify:checks`, the unit tests in three parts, the coverage run and the build on separate
  runners, and the end-to-end of both apps, each in two parts on machines of their own, on the
  build as soon as it is made. The unit parts are the first half of `npm test` with `--shard`; the
  coverage run is its second half, whole, because its thresholds are the pure packages' as a set.
  Each writes a JSON report (`.vitest/`, ignored). The summary of each run shows the time of every gate and the fifteen
  slowest test files, so a file that grows is seen in the pull request that grew it. Local
  `verify` keeps the complete gate in order on one machine.
- A pull request is merged with "Merge when ready", which puts it in the merge queue. From the
  command line, the GraphQL mutation `enqueuePullRequest` does the same; `gh pr merge` does not,
  because it goes through auto-merge, which the repository keeps off. The queue builds the exact
  merge, the base with every entry ahead of it and this one, and runs the workflow on it once. Windows runs the
  node tests and the end-to-end of each app; macOS runs the end-to-end of each app where the
  change reaches the system layer. Each app has a runner of its own: both in a row outlast the job
  ceiling on a hosted Mac, and Windows keeps focus and clipboard apart. `main` receives the merge
  only if that run passes, and nothing runs again on `main`. A pull request does not have to be up
  to date with `main`.
- The label `ci:full` asks a pull request for what the queue will run, ahead of it. The label is
  read when a run starts, so add it and then rerun the workflow. `e2e:macos` adds macOS to such
  a run.
- A pull request owes two checks: `gate`, which waits for every job of `ci.yml` (a job its own
  condition skipped passes; one that failed or was cancelled fails it, named), and
  `contribution rules`. Jobs are added, renamed or split without touching the ruleset in
  `.github/rulesets/main.json`, which is the source of what `main` requires.
- A failure that is not the change's, a flaky test, takes the pull request out of the queue: queue
  it again. Catch that test with the `flakes` workflow and fix it in its own pull request.
- In a `ci:full` run, a commit that only touches e2e tests does not repeat the Windows and macOS
  checks an earlier commit of the pull request left green; Linux always runs, and the queue
  repeats nothing. To repeat a check with no new commit, `gh run rerun <run> --failed` runs only
  what failed.

## Layout

Two Electron apps, one codebase. `apps/async` speaks realtime protocols (WebSocket, Socket.IO,
AsyncAPI); `apps/sync` speaks request and response (HTTP, GraphQL, OpenAPI, Postman, HAR, curl).
They never import each other.

A package's layer comes from its dependencies: with `react` it is **dom**, with `electron` it is
**platform**, with neither it is **pure**.

```
pure       schema  store-fs  git  vars  validate  ipc
           interop-core  interop-formats  transport-async  transport-sync  graphql  codegen  merge  script
platform   host
dom        i18n  icons  ui                   primitives: strings, glyphs, controls, theme
           shell                             chrome: grid, tabs, sidebar, palette, session
           collections  docs  env  exchange  graphql-editor  prefs  repos  updates  workspace    features both apps mount
apps/      async  sync
```

A package is `package.json` (`@mandor/<name>`, `exports` to `./src/index.ts`), `src/index.ts` as
its only barrel, and `tests/` mirroring `src/`. What both apps use is registered in both apps in
the same pull request. An `if` on the kind of app inside `packages/` is a boundary in the wrong
place: that code belongs in `apps/<app>/src/renderer/features/`.

In an app's `package.json`, `dependencies` lists only what main loads from `node_modules` at run
time, which is all the installer carries. Everything the bundles already hold, the `@mandor/*`
packages included, goes under `devDependencies`.

What an app runs is written in ASCII, every other character as its escape
(`tools/workspace/ascii-bundle.mjs`): the engine keeps the text of a file for as long as it runs,
at two bytes a letter when a single one is out of ASCII. A `String.raw` template takes no escape,
so one that reaches a bundle has to be ASCII already, or the build stops and names it.

## Dependencies

Every dependency sits at its latest stable release and `npm audit` stays at zero. This is not
housekeeping: an old version is a bug nobody has filed yet, and a gap left open for months closes
only through a jump nobody can review. Every dependency has one exact version across all the
manifests; a test fails otherwise.

`npm run deps:upgrade` moves everything to the latest stable release that has been out for three
days: the manifests through `ncu` (`.ncurc.cjs` says what it holds back and why), then the
overrides below along their own line, since `ncu` never reads them. It installs, then runs
`npm audit`. It names a new major of an override instead of taking it.

A release that breaks something is adopted by changing the code that uses it, in the same pull
request. Pinning the old one is not a fix, and neither is hiding the new one behind an override.

`overrides` in the root `package.json` is the last resort, for one case only: a package we do not
own asks for a version with an advisory, no release of it asks for a fixed one, and no change of
ours removes it. Every override is a cost: npm stops resolving that package, `ncu` and Dependabot
stop moving it, and nobody sees the day upstream ships the fix. So every override:

- has its row below: why it exists, and what makes it go;
- still replaces a version a dependent asks for, and holds none below what it asks;
- gives the same version Mandor declares, when Mandor depends on that package too;
- crosses a major of what its dependent asks only with its proof: a `describe` named after its
  key in `tools/tests/override-majors.test.mjs`, which shows that what the major changed is out
  of the dependent's way.

`tools/tests/overrides.test.mjs` fails on any of these. When it says an override is no longer
needed, it goes with its row in that same pull request.

| Override                       | Why                                                                                                                                                                                                              | Goes when                                                                                    |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `@electron/asar`               | electron-builder 26 pins `@electron/asar` 3.4.1, and its `glob` 7 has no fix of GHSA-c6wh-w8c3-cv3g. Only `app-builder-lib` reads it for the app it packs, and it already loads it as the ES module asar 4 is.   | electron-builder 27 asks for `@electron/asar` 4.                                             |
| `dompurify`                    | `monaco-editor` pins 3.4.17, under the fix of GHSA-qm7q-q8h9-jg8q.                                                                                                                                               | `monaco-editor` pins a fixed release.                                                        |
| `engine.io-client@~6.6.1 > ws` | The Socket.IO client asks for `ws` ~8.21, under the fix of GHSA-37g9-w4hg-h9qr; it gets the `ws` the apps use.                                                                                                   | `engine.io-client` asks for `ws` 8.23 or later.                                              |
| `js-beautify > glob`           | `js-beautify` asks for glob 13, which has no fix of GHSA-qxr8-q827-836c. Only its command line reads glob, and the app loads its markup layout alone.                                                            | `js-beautify` asks for a fixed glob.                                                         |
| `minimatch@^9.0.3`             | `@electron/universal` 2, under electron-builder 26, asks for minimatch 9; the fix of GHSA-c859-jr93-m5j4 is only in 11.                                                                                          | electron-builder ships `@electron/universal` 3, which needs no minimatch.                    |
| `minimatch@^10`                | electron-builder 26 and the `editorconfig` of `js-beautify` ask for minimatch 10, with the same advisory.                                                                                                        | electron-builder 27 and `js-beautify` ask for minimatch 11.                                  |
| `parseuri`                     | The Socket.IO v2 client, which reaches v2 servers, asks for parseuri 0.0.6, open to GHSA-6fx8-h7jm-663j with no fix in that shape. `packages/transport-async/vendor/parseuri` is our own copy, without the flaw. | Mandor stops speaking Socket.IO v2.                                                          |
| `semver@~7.7.3`                | electron-updater 6 and electron-builder 26 ask for semver ~7.7.3, under the fix of GHSA-rfgr-cjwv-66j6, which came in 7.8.6. The updater ships in both apps.                                                     | electron-updater and electron-builder ask for semver 7.8.6 or later.                         |
| `tar`                          | electron-builder and node-gyp ask for tar 7; the advisories against it are fixed only in 8.                                                                                                                      | electron-builder and node-gyp ask for tar 8.                                                 |
| `temp > rimraf`                | `electron-winstaller` asks for `temp`, and `temp` asks for rimraf 2.6, whose `glob` 7 has the same advisory. Only the Squirrel installer reaches it, and neither app builds one.                                 | `temp` asks for a rimraf with a fixed `glob`, or electron-builder drops electron-winstaller. |

The weekly `security` workflow runs the same `npm audit` on `main`, for advisories published since
the last merge.

## Boundaries

`npm run depcruise` enforces them; each rule in `.dependency-cruiser.cjs` is named after what it
forbids. `no-circular` and `no-orphans` are errors: every new file outside `tools/` is imported
by something.

`schema-depends-on-nothing` · `ipc-is-types-only` · `ui-knows-no-domain` ·
`pure-packages-have-no-runtime-host` · `store-fs-does-not-run-git` ·
`merge-touches-neither-git-nor-disk` · `vars-imports-only-schema` · `validate-imports-only-itself`
· `interop-imports-only-schema-and-itself` ·
`asyncapi-imports-only-schema-itself-and-the-sample-generator` · `formats-do-not-import-formats` ·
`a-format-library-stays-in-its-format` · `listing-a-format-loads-no-parser` · `transport-stays-a-leaf` ·
`features-do-not-import-features` · `shell-knows-no-feature-and-no-host` · `host-has-no-renderer`
· `host-names-no-format` · `no-app-type-choice-outside-apps` · `runner-names-the-transport-it-is-handed`
· `the-cli-loads-only-pure-packages` · `mcp-sdk-lives-in-the-cli` · `the-two-apps-ignore-each-other` ·
`js-yaml-drops-comments` · `quickjs-lives-in-script` · `engine-loads-only-in-the-worker` ·
`node-vm-is-no-sandbox`.

## Lint

Core: `max-lines` 200 (code only; 250 in tests), `curly` on every block, `no-else-return`, `no-nested-ternary`,
`max-depth` 2, `complexity` 10, `max-statements` 20, `max-params` 4, `one-var: never`, one import
per module with its types inline (`no-duplicate-imports`), `import type` for a line that
only names types (`no-import-type-side-effects`), blank lines
between blocks, no `export default`, no type holding a function that returns `ReactNode` or
`ReactElement` (what is drawn is a child in the tree), and a function of the module declared with
`function`, not as a `const` arrow. Prettier wraps at 100. The rules of hooks
(`eslint-plugin-react-hooks`, recommended set, `exhaustive-deps` as an error) apply to `src/`:
nothing read from a ref or the clock while drawing, no state set the moment an effect runs.

Project rules (`tools/eslint-rules/`; the ones about file shape apply to `src/` only):

| Rule                                     | Requires                                                                      |
| ---------------------------------------- | ----------------------------------------------------------------------------- |
| `mandor/one-error-per-file`              | one error class, alone in its file                                            |
| `mandor/no-inner-barrel`                 | re-exports only from `src/index.ts` or a feature                              |
| `mandor/no-vague-file-name`              | no `utils`, `types`, `errors`, `helpers`                                      |
| `mandor/no-role-directory`               | no `src/errors/`, `src/constants/`, `src/schemas/`                            |
| `mandor/require-component-identity`      | `data-part` on the root of every component                                    |
| `mandor/no-component-prop`               | no component or glyph travels through props                                   |
| `mandor/no-component-ternary`            | a conditional piece is drawn by a component of its own, never by `?:` or `&&` |
| `mandor/component-file-holds-components` | hooks and functions go to files of their own; classes, tables and props stay  |
| `mandor/no-loose-component`              | nothing loose in `components/`: one folder per zone                           |
| `mandor/props-type-name`                 | props named `<Component>Props`                                                |
| `mandor/no-native-control`               | `button`, `input`, `select` only in `@mandor/ui`                              |
| `mandor/no-vendor-primitive`             | `radix-ui` only in `@mandor/ui`                                               |
| `mandor/no-foreign-icon-source`          | glyphs only from `@mandor/icons`; brand marks beside their app                |
| `mandor/no-inline-notice`                | notices by toast, notice centre or activity log, never inline in a panel      |
| `mandor/dialog-needs-policy`             | every modal states `// modal-policy:` with one of 4 reasons                   |
| `mandor/no-app-kind-branch`              | a package never compares with `'async'` or `'sync'`                           |
| `mandor/no-kind-branch`                  | what differs by kind comes from a typed table, not `switch` or `if` runs      |
| `mandor/hook-file-name`                  | the file that exports a hook is named after the hook                          |
| `mandor/no-pending-work-comment`         | no `TODO`, `FIXME`, `XXX` or `HACK` in a comment                              |
| `mandor/no-double-assertion`             | no `as unknown as`: the value gets the type it has, by a narrow type or guard |

## Tests

| Kind      | Where                                    | Environment                          |
| --------- | ---------------------------------------- | ------------------------------------ |
| unit-node | `packages/*/tests/`                      | node, `.test.ts`                     |
| unit-dom  | `packages/{ui,shell,<feature>}/tests/`   | jsdom                                |
| app       | `apps/<app>/tests/unit-{node,dom}/`      | node or jsdom                        |
| fs        | `packages/store-fs/tests/`               | node, real temporary disk            |
| git       | `packages/git/tests/`                    | node, remote = local bare repository |
| e2e       | `apps/{async,sync}/tests/e2e/`           | Playwright + `_electron`             |
| types     | `{packages,apps}/*/tests/**/*.test-d.ts` | `tsc` only                           |

- A test outside these paths does not run, and a file shaped like a test that no runner picks up
  fails the guards.
- `.only` fails. A skipped test needs `// skip-policy: <reason>`; a wait on the clock needs
  `// timing-policy: <reason>`. Wait for a condition instead.
- Clearing a folder passes `maxRetries: 10`: Windows holds a file a moment after its last reader.
- Every test reaches an assertion. Anything written to `console.error` or `console.warn` fails it.
  In an e2e, the same goes for the console of a window, and for what it throws with nobody to
  catch it: the close of the app fails the test on it.
- A test that draws a `lazy` component waits for its load; if it does not, the test fails, not
  whichever one the load lands in (`lazyLoaded(…)` in the `support/` of each app, or a `findBy…`).
- Pure packages are covered at 100 %, measured by the node tests alone.
- Every new `.ts`/`.tsx` under `packages/*/src` or `apps/*/src` is named by a test of its package.

## Interface and design

- Interface strings live in `packages/i18n/src/lang/`, in English and Spanish. None of them uses
  version-control vocabulary or contains an absolute path: a test checks it.
- Tokens live in `packages/ui/src/styles/`; `scales.css` is the source of every height. Glyphs
  live in `packages/icons/src/glyph/`. The accent colour is for focus, the primary action, what
  is switched on (checkbox, switch) and the app mark only; hover, selection and active are grey.
- `npm run design` checks markup and tokens; exceptions carry `// band-policy:` or
  `// markup-policy:` with the reason. It also refuses a physical side (`ml-`, `right-`,
  `text-left`, `border-left`…): the layout names the start and the end of the line, so a
  language written from the right turns it round. And it refuses a rule of `runtime.css`,
  `table.css` or `rail.css` that a utility of the same element always wins over: it never shows.
  Last, it refuses a `:has()` asked of the window (`body`, `html`, `:root`, `#root`): each thing
  drawn anywhere would style all of it again.
- The design standard is the `ui-design` skill. Its project hooks: the focus rule lives once in
  `packages/ui/src/styles/focus.css` and reaches a control through `data-focus-frame` (it has a
  line of its own) or `data-focus-ring` (it has none); a glyph of work in progress turns under
  `data-spin`; every list of pairs is `KeyValueTable` from `@mandor/env`.

## Security

Windows run with `contextIsolation`, `sandbox` and no `nodeIntegration`, under a strict CSP. The
preload is typed and both edges of IPC are validated with zod. Secrets go to Electron's
`safeStorage` and never into the user's files. Each realtime transport accepts only its own URL
schemes, checked in the main process. No code path force-pushes.

## Branches, commits and pull requests

- Branch from `main` as `type/short-description`. One branch, one change, one pull request.
- Titles follow `type(scope): description`, at most 120 characters. Types: `feat`, `fix`,
  `refactor`, `test`, `docs`, `build`, `chore`.
- No `Co-Authored-By` trailers: the QA gate rejects them.
- Pull requests are squashed. Six checks must be green; history on `main` is linear.
