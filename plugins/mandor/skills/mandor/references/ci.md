# CI

Job needs Node 22.19 or later and a checkout of the repo the work syncs to. No app, no account.

```yaml
- uses: actions/checkout@v7
  with:
      repository: acme/api-collections
      path: collections
      token: ${{ secrets.COLLECTIONS_TOKEN }}
- uses: actions/setup-node@v7
  with:
      node-version: 22
- run: npx @usemandor/cli run "Payments/Orders" --repo collections --env Staging --strict --out reports
  env:
      MANDOR_VAR_API_TOKEN: ${{ secrets.API_TOKEN }}
- uses: actions/upload-artifact@v7
  if: always()
  with:
      name: mandor-reports
      path: reports
```

- `--repo <dir>`: read that checkout. Always in CI: without it the CLI looks for the folders of the
  app, and a runner has none.
- `--strict`: always in CI. Without it a request with no test passes on a 500 and the job is green. It also fails an
  answer that differs from the schema of its example, or that could not be judged against it.
  Never with `--no-scripts`: exit 2.
- Secret: `MANDOR_VAR_<NAME>`, in capitals, anything but a letter or digit as `_`. `api-key` is
  `MANDOR_VAR_API_KEY`. The value comes from the secrets of the CI, never from the file. Missing:
  `{{name}}` goes out literal, usually a 401.
- A file field or binary body needs its file named: `--file <field>=<path>`, `--body-file <path>`,
  with files the person chose for the job. A field or a body that no request of the run has: exit 2,
  and the error names the file fields there are.
- `--out <dir>` writes `mandor-results.json` and `mandor-junit.xml`. `--reporter json` or `junit` keeps
  one.
- `--bail` stops at the first failure. `--tags smoke` and `--exclude-tags slow` pick requests.
- OAuth with a browser cannot run here: client credentials, or leave those requests out by tag.
- Private authority: `--cacert ca.pem`. `--insecure` only if the person asks.

| Exit | Means                                                          |
| ---- | -------------------------------------------------------------- |
| 0    | Nothing failed. Read `totals.unverified` before saying checked |
| 1    | A request or a test failed, or a file did not load             |
| 2    | Wrong command, or the address reaches no request               |
| 130  | Cut: Ctrl+C, a signal, a closed terminal                       |

JSON: `reportVersion`, `steps`, `totals`, `unreadable`, `stopped`, `passed`. Fields stay; new ones are
only added. `stopped` is `bail` or `cancelled`: not every request ran, say so. `id` of each step and of
each `unreadable` file: the one `mandor run --id` and the tools take.

Check a workspace file: `npx @usemandor/cli validate shop.mandor.yaml --strict`.

`mandor import --repo <dir>` writes into the checkout and commits nothing: that is the job's to do.
