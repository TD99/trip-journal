# Contributing

## Issues

Pick a form under **New issue**; it fills in the start of the title. A title is one of these prefixes followed by what it is about, such as `[Bug]: Photo link is refused`:

`[Bug]:` `[Feature]:` `[Improvement]:` `[Theme]:` `[Accessibility]:` `[Infra]:` `[Docs]:` `[Question]:`

The **Issue titles** workflow adds `needs info` and a comment to any other title, also on issues made from the command line, and takes both away once it is renamed. A form also asks for the urgency; for people who work on the repository the workflow copies it into the `Urgency` field.

## Branches and commits

`main` is always releasable. Work on a short-lived branch and open a pull request; it is squashed, so its title becomes the commit. Pull requests are open to collaborators, need their checks to pass, and need the owner's approval. Ideas and bugs from anyone else are welcome as issues.

Titles and commits are [Conventional Commits](https://www.conventionalcommits.org):

`npm ci` installs a git hook that rejects any other message.

| Prefix                                              | Use for                                           | Version |
| --------------------------------------------------- | ------------------------------------------------- | ------- |
| `fix:`                                              | Something broken now works                        | patch   |
| `feat:`                                             | Something new for the user                        | minor   |
| `feat!:` or `BREAKING CHANGE:`                      | Data or behaviour that older copies cannot handle | major   |
| `docs:` `refactor:` `test:` `build:` `ci:` `chore:` | Everything else                                   | none    |

## Formatting

[Prettier](https://prettier.io) formats the code and `tofu fmt` the infrastructure; pull requests are checked for both. `npm run format` does it for you.

## Releasing

Nothing is tagged or edited by hand. Merge the open **release** pull request: that sets the version in `package.json`, publishes the release notes on GitHub, creates the tag and the GitHub release, and deploys.

To roll back, run the **Deploy** workflow with an earlier tag. Hosting and rules both return to that version; data in the database does not change.

## Infrastructure

Change [`infra/`](infra) through a pull request: the plan is posted on it, and merging applies it.

## Backups

`scripts/backup.ts` saves every Firestore document to one compressed, encrypted file and writes it back. It does not include files in Google Drive or the Google accounts. Changes made during the export can be half included.

The **Backup** and **Restore** workflows here are only for calling: neither the data nor a copy of it belongs in a public repository. To run them, set up a private repository of your own.

1. **Google, once.** Create two service accounts in the Firebase project: one with `roles/datastore.viewer` for backups, one with `roles/datastore.user` for restores. Create a workload identity pool and an OIDC provider for `https://token.actions.githubusercontent.com` whose condition admits only your private repository on its main branch, and let that repository use both accounts (`roles/iam.workloadIdentityUser`).
2. **Secret.** Store a random passphrase of at least 20 characters in your password manager and as `BACKUP_PASSPHRASE` in the private repository. Without it no backup can be opened.
3. **Variables** in the private repository: `PROJECT_ID`, `IDENTITY_PROVIDER` (the provider's full name), `BACKUP_ACCOUNT` and `RESTORE_ACCOUNT`.
4. **A daily workflow** there, as `.github/workflows/backup.yml`:

```yaml
name: Backup
on:
  schedule:
    - cron: '17 2 * * *'
  workflow_dispatch:
jobs:
  backup:
    permissions:
      actions: read
      contents: read
      id-token: write
      issues: write
    uses: TD99/trip-journal/.github/workflows/backup.yml@<commit sha> # main
    with:
      project: ${{ vars.PROJECT_ID }}
      identity-provider: ${{ vars.IDENTITY_PROVIDER }}
      service-account: ${{ vars.BACKUP_ACCOUNT }}
    secrets:
      passphrase: ${{ secrets.BACKUP_PASSPHRASE }}
```

A restore workflow calls `restore.yml` the same way from `workflow_dispatch`, with `run-id`, `trip` and `confirm` as its inputs and `RESTORE_ACCOUNT` as the account.

Pin the call to a commit, so that only code you have looked at runs next to your data; the scripts come from that same commit. Let Dependabot (`package-ecosystem: github-actions`) propose newer ones.

Backups are kept for five days (`retention-days`). A failed or missing one opens an issue in the private repository.

### Restoring by hand

Download `database-backup` from a run, set `BACKUP_PASSPHRASE`, and:

```
node scripts/backup.ts check backup.tjb
node scripts/backup.ts restore backup.tjb                                  # the local emulator
node scripts/backup.ts restore backup.tjb --project <id> --trip <id> --yes # the real one
```

Restoring overwrites the documents in the file. Those added since stay.

## Dependencies

Dependabot proposes updates every Monday, grouped. Updates to what the app ships are `fix(deps):` and are released; updates to tooling are `build(deps-dev):` or `ci(deps):` and are not.

Dependabot cannot read `mise.toml`, so the **Tool updates** workflow checks the tools in it every Monday and opens one `build(deps):` pull request. It does not propose a new Java release; change `temurin-25` by hand.

## What’s new

After an update the app shows highlights from [`src/releases.ts`](src/releases.ts): an icon, a title and a short text each, written for travellers. Every major and minor release needs an entry; a fix release may have one.

Add the entry along with the `feat:` commit, under the version the release pull request will have. Without it that pull request fails its tests and nothing is deployed.

## Private data

Never commit real trip data, names, addresses, keys or `.env` files. Keep them in `data/`, which git ignores. `npm run check:private` fails the build if such a file is tracked.
