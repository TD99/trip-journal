# Contributing

## Branches and commits

`main` is always releasable. Work on a short-lived branch and open a pull request; it is squashed, so its title becomes the commit.

Titles and commits are [Conventional Commits](https://www.conventionalcommits.org):

`npm ci` installs a git hook that rejects any other message.

| Prefix | Use for | Version |
|---|---|---|
| `fix:` | Something broken now works | patch |
| `feat:` | Something new for the user | minor |
| `feat!:` or `BREAKING CHANGE:` | Data or behaviour that older copies cannot handle | major |
| `docs:` `refactor:` `test:` `build:` `ci:` `chore:` | Everything else | none |

## Releasing

Nothing is tagged or edited by hand. Merge the open **release** pull request: that sets the version in `package.json`, writes `CHANGELOG.md`, creates the tag and the GitHub release, and deploys.

To roll back, run the **Deploy** workflow with an earlier tag. Hosting and rules both return to that version; data in the database does not change.

## Dependencies

Dependabot proposes updates every Monday, grouped. Updates to what the app ships are `fix(deps):` and are released; updates to tooling are `build(deps-dev):` or `ci(deps):` and are not.

## Private data

Never commit real trip data, names, addresses, keys or `.env` files. Keep them in `data/`, which git ignores. `npm run check:private` fails the build if such a file is tracked.
