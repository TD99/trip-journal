# Trip Journal

A private, mobile-first PWA for planning a group holiday: who can come and when, what people actually want to do, and what is still undecided.

React, TypeScript and Vite, on Firebase (Authentication, Firestore, Hosting) within the free Spark plan.

## Run it locally

[mise](https://mise.jdx.dev) provides every tool at the version in [`mise.toml`](mise.toml): Node, Java, OpenTofu, the Google Cloud CLI and the GitHub CLI. No Firebase account is needed.

```powershell
mise trust
```
```powershell
mise install
```
```powershell
mise run setup
```
Start the emulators; they come up filled with a demo trip:
```powershell
mise run emulators
```
In a second terminal:
```powershell
mise run dev
```
Open http://localhost:5173 and use **Local test** to sign in.

The demo trip is the made-up one in `seed/sample.json`. If `data/private/seed.json` exists, it is used instead. That folder is ignored by git.

| Command | What it does |
|---|---|
| `mise run check` | Everything CI checks, apart from the database rules |
| `mise run rules` | Database rules against their own emulator (stop the running ones first) |
| `npm run seed -- --organizer you@example.com` | Fill the local emulator again |

## Delivery

| Event | What happens |
|---|---|
| Pull request | Types, tests, build and rules tests |
| Push to `main` | The same checks, then the release pull request is updated |
| Release pull request merged | Version tagged, changelog written, deployed to **production** |
| **Deploy** workflow run by hand | Any earlier tag goes back to production (rollback) |

Versions follow [Semantic Versioning](https://semver.org) and are worked out from [Conventional Commits](https://www.conventionalcommits.org). See [CONTRIBUTING.md](CONTRIBUTING.md).

## Infrastructure

The Google project and the GitHub repository settings are declared in [`infra/`](infra), and managed with [OpenTofu](https://opentofu.org) through mise. Everything stays on the free Spark plan.

The state is kept on a [Terrastate](https://github.com/webhippie/terrastate) server behind Cloudflare Access, and encrypted before it is sent.

**On GitHub.** A push to `main` that touches `infra/` runs the **Infrastructure** workflow, which shows the plan. To apply, read it, then press **Run workflow**. A plan that destroys something is refused.

**Locally.** The same state, the same commands:

```powershell
gcloud auth application-default login
```
```powershell
gh auth login
```
```powershell
mise run infra:plan
```
```powershell
mise run infra:apply
```

Locally, copy `infra/terraform.tfvars.example` to `infra/terraform.tfvars`, and create `mise.local.toml`. Neither is committed.

```toml
[env]
TF_VAR_state_passphrase = ""
TERRASTATE_ADDRESS = "https://<server>/remote/<name>"
TERRASTATE_ACCESS_USERNAME = ""
TERRASTATE_ACCESS_PASSWORD = ""
CF_ACCESS_CLIENT_ID = ""
CF_ACCESS_CLIENT_SECRET = ""
```

The Cloudflare Access application needs a **Service Auth** policy for that service token. Set `adopt` to take over a project that already exists.

The workflow signs in to Google as `github-infra`, which can change access grants and so can in effect do anything in the project. Only the `infrastructure` environment, which runs from `main` alone, may use it.

What has to be done by hand, once:

1. **Sign-in.** In the Firebase console enable **Authentication > Google** (managing it from code needs the Blaze plan). For a custom domain, add it to the authorised domains and add `https://<domain>/__/auth/handler` as a redirect URI of the OAuth web client.
2. **DNS** for a custom domain: the records Firebase Hosting asks for.
3. **Release app.** So release pull requests run their checks without waiting for approval, [create a GitHub App](https://github.com/settings/apps/new) with repository permissions **Contents**, **Issues** and **Pull requests** (read and write), install it on the repository, put its Client ID in `release_app_client_id` and set the secret `RELEASE_APP_PRIVATE_KEY`.
4. **Infrastructure app.** A second app with repository permissions **Administration**, **Environments** and **Variables** (read and write) and **Actions** (read only), installed on the repository. Put its Client ID in `infra_app_client_id`.
5. **Secrets** on the `infrastructure` environment: `TF_STATE_PASSPHRASE`, `INFRA_APP_PRIVATE_KEY`, `TERRASTATE_ACCESS_USERNAME`, `TERRASTATE_ACCESS_PASSWORD`, `CF_ACCESS_CLIENT_ID` and `CF_ACCESS_CLIENT_SECRET`.

A brand new project must first exist in Google Cloud, and `serviceusage.googleapis.com` and `cloudresourcemanager.googleapis.com` must be enabled on it.

## Trip data

No real trip data belongs in this repository. Load it into a project once, from your own machine, with `GOOGLE_APPLICATION_CREDENTIALS` pointing at a key kept outside this folder:

```powershell
npm run seed -- --organizer you@example.com --project your-project --file data/private/seed.json
```

Then invite travellers under **Organize > People**. No email is sent; tell them the address.

## How it works

- **One vote, always open.** Everyone swipes the same list: yes, no, must-do (swipe up) or skip. New ideas appear in every deck. There are no rounds or deadlines.
- **Not coming hides, never deletes.** That traveller's days, votes and notes leave the group views and return if the answer changes. Until then they cannot add new ones in the app. This is a display rule, not a security one.
- **No approval step.** Organizers and editors can add, edit, remove and restore ideas.
- **Everything written is shared.** Notes are visible to everyone on the trip; the planning notes are also editable by everyone.
- **Support** = (yes + must-do) / people counted. Must-do breaks ties, then fewer noes. A missing answer is never a no.
- **Ready to discuss:** at least 75% answered and 60% said yes, must-do or no, rounded up.
- **Groups** only change who is counted. "There for" a route stop means at least one free or flexible day in that block.
- A date is stored as `YYYY-MM-DD` at the destination and never converted. You count as there from the day you land through the day you fly home.
- A change to price, booking, season, area or category makes a new idea version, which puts the card back in people's decks.

## Data and security

Everything is denied unless `firestore.rules` allows it: a verified Google identity that is on the trip's allowlist, or a website admin. Roles per trip: **organizer** (everything, including people, roles and trip details), **editor** (takes part and edits the route, ideas, decisions and planning notes) and **viewer** (takes part, but changes nothing shared). Website admins (`admins/{email}`, written only from the console or a trusted script) have organizer rights on every trip and are the only ones who can start one. Nobody can write another person's availability, votes or notes; organizers can set another person's role, RSVP and sign-in email. Emails live in an organizer-only allowlist; travellers see names and pictures. A person can be listed without an email and given one later. Every saved idea keeps a version entry.

## Not in this version

Trip-specific custom categories, coordinates and maps, uploading photos, and the later features (Drive, itinerary, check-ins, journal). Every screen reads all ideas, which is fine for a few hundred. Undo covers the current session only; any answer can still be changed on the idea's page.

## License

[PolyForm Noncommercial 1.0.0](LICENSE): you may use, change and share it for any noncommercial purpose. Copies must carry the license and its `Required Notice` credit line. Commercial use is not allowed. Photos, fonts and third-party libraries keep their own licenses.
