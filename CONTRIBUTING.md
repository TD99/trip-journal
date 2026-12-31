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

The **Backup** workflow saves the whole database every night to one encrypted file and keeps it for five days, under the run's **Artifacts** as `database-backup`. It holds everything in Firestore, not files in Google Drive or the Google accounts. Changes made during the few seconds of the export can be half included.

A failed or missing backup opens an issue. GitHub switches schedules off after 60 days without activity in the repository; it mails first, and a press of **Enable workflow** turns it back on.

### Once, to set up

After the infrastructure change is applied, store a long random passphrase (at least 20 characters) in your password manager and in the `backup` environment. **Without it the backups cannot be opened.**

```
gh secret set BACKUP_PASSPHRASE --env backup
```

Then run **Actions → Backup → Run workflow** once.

### Restoring

1. Download the artifact from a **Backup** run and unzip it to get `backup.tjb`.
2. Set `BACKUP_PASSPHRASE` in your terminal, and check the file: `node scripts/backup.ts check backup.tjb`
3. Try it locally first, with the emulators running: `node scripts/backup.ts restore backup.tjb`
4. Sign in to Google (`gcloud auth application-default login`) and write it back, all of it or one trip:
   `node scripts/backup.ts restore backup.tjb --project <id> --trip <trip id> --yes`

Restoring overwrites the documents in the file. Those added since stay.

## Dependencies

Dependabot proposes updates every Monday, grouped. Updates to what the app ships are `fix(deps):` and are released; updates to tooling are `build(deps-dev):` or `ci(deps):` and are not.

Dependabot cannot read `mise.toml`, so the **Tool updates** workflow checks the tools in it every Monday and opens one `build(deps):` pull request. It does not propose a new Java release; change `temurin-25` by hand.

## What’s new

After an update the app shows highlights from [`src/releases.ts`](src/releases.ts): an icon, a title and a short text each, written for travellers. Every major and minor release needs an entry; a fix release may have one.

Add the entry along with the `feat:` commit, under the version the release pull request will have. Without it that pull request fails its tests and nothing is deployed.

## Private data

Never commit real trip data, names, addresses, keys or `.env` files. Keep them in `data/`, which git ignores. `npm run check:private` fails the build if such a file is tracked.
