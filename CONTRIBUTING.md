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

Nothing is tagged, numbered or edited by hand. Merge the open **release** pull request: that sets the version in `package.json`, publishes the release notes on GitHub, creates the tag and the GitHub release, and deploys. A comment on it then says whether the version is live.

### Rolling back

1. Open **Actions → Deploy → Run workflow**.
2. Enter the tag to go back to, such as `v1.2.0`, and run it.

Hosting and rules both return to that version; data in the database does not change. The next release moves forward again, so fix or revert the cause before merging it.

### An urgent fix

1. Open a pull request titled `fix: …` with the fix, and merge it once its checks pass.
2. Wait for the release pull request to update, then merge it.
3. Wait for the comment saying it is live. If the release holds other changes that must not ship yet, roll back first and revert them.

## Infrastructure

Change [`infra/`](infra) through a pull request: the plan is posted on it, and merging applies it.

## Dependencies

Dependabot proposes updates every Monday, grouped. Updates to what the app ships are `fix(deps):` and are released; updates to tooling are `build(deps-dev):` or `ci(deps):` and are not.

Dependabot cannot read `mise.toml`, so the **Tool updates** workflow checks the tools in it every Monday and opens one `build(deps):` pull request. It does not propose a new Java release; change `temurin-25` by hand.

## What’s new

After an update the app shows highlights: an icon, a title and a short text each, written for travellers. All past ones are under **What’s new** in the account menu.

Write the note in the pull request that makes the change, under **What will travellers notice?** in its description. A `feat:` needs one; a `fix:` may have one. The **Release note** check says what is missing and previews it in its summary, and warns where a change people see would not be released.

The **Release notes** workflow copies the notes of everything merged into `src/releases.json` on the release pull request, under its version. To correct one, edit the description of the original pull request, also after it is merged.

## Private data

Never commit real trip data, names, addresses, keys or `.env` files. Keep them in `data/`, which git ignores. `npm run check:private` fails the build if such a file is tracked.
