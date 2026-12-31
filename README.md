<div align="center">

<img src="public/icon.svg" width="88" alt="">

# Trip Journal

**A neat planner for group holidays.**

![PWA](https://img.shields.io/badge/PWA-5A0FC8?style=flat-square&logo=pwa&logoColor=white)
![React](https://img.shields.io/badge/React-087EA4?style=flat-square&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-DD2C00?style=flat-square&logo=firebase&logoColor=white)
![OpenTofu](https://img.shields.io/badge/IaC-FFDA18?style=flat-square&logo=opentofu&logoColor=black)
[![License](https://img.shields.io/badge/PolyForm%20Noncommercial-2E7D32?style=flat-square&logo=data:image/svg%2Bxml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSJ3aGl0ZSIgc3Ryb2tlLXdpZHRoPSIyIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiPjxwYXRoIGQ9Ik0xMiAzdjE4TTcgMjFoMTBNNCA3aDE2TTYgN2wtMyA3YTMgMyAwIDAgMCA2IDB6TTE4IDdsLTMgN2EzIDMgMCAwIDAgNiAweiIvPjwvc3ZnPg%3D%3D)](LICENSE)

<img src=".assets/readme-hero.jpg" alt="Three phones showing the calendar, the trip home screen and the swipe deck of a made-up trip">

</div>

## Features

<table>
<tr>
<td width="33%" align="center" valign="top">
<br>
<img src=".assets/icons/discover.svg" width="36" height="36" alt="">

**Idea discovery**

Swipe or tap yes, no or must-do. Everyone works through the same deck, and editors can add to it.
<br>
</td>
<td width="33%" align="center" valign="top">
<br>
<img src=".assets/icons/calendar.svg" width="36" height="36" alt="">

**Shared availability**

Mark days as free, tentative or unavailable, add arrival and departure dates, and see where the group overlaps.
<br>
</td>
<td width="33%" align="center" valign="top">
<br>
<img src=".assets/icons/results.svg" width="36" height="36" alt="">

**Transparent results**

Group favourites, must-dos and split opinions, always with the underlying counts. Export to Markdown, CSV or JSON.
<br>
</td>
</tr>
<tr>
<td width="33%" align="center" valign="top">
<br>
<img src=".assets/icons/trips.svg" width="36" height="36" alt="">

**Multiple trips and roles**

Separate trips with their own route stops, members, and organizer, editor and viewer roles.
<br>
</td>
<td width="33%" align="center" valign="top">
<br>
<img src=".assets/icons/install.svg" width="36" height="36" alt="">

**Installable**

Runs from the home screen, keeps an offline copy, and summarises what changed after an update.
<br>
</td>
<td width="33%" align="center" valign="top">
<br>
<img src=".assets/icons/private.svg" width="36" height="36" alt="">

**Private by default**

Google sign-in plus a per-trip guest list, enforced by the database rules.
<br>
</td>
</tr>
</table>

## Documentation

The full guide, with screenshots, is in the **[wiki](https://github.com/TD99/trip-journal/wiki)**.

<table>
<tr>
<td width="33%" valign="top">

**Travelling**

Join a trip and have your say.

- [Getting started](https://github.com/TD99/trip-journal/wiki/Getting-started)
- [Calendar](https://github.com/TD99/trip-journal/wiki/Calendar)
- [Discover and voting](https://github.com/TD99/trip-journal/wiki/Discover-and-voting)
- [Results](https://github.com/TD99/trip-journal/wiki/Results)
- [Troubleshooting](https://github.com/TD99/trip-journal/wiki/Troubleshooting)

</td>
<td width="33%" valign="top">

**Organizing**

Set up a trip and look after it.

- [Organizing a trip](https://github.com/TD99/trip-journal/wiki/Organizing-a-trip)
- [People and roles](https://github.com/TD99/trip-journal/wiki/People-and-roles)
- [Managing ideas](https://github.com/TD99/trip-journal/wiki/Managing-ideas)
- [History](https://github.com/TD99/trip-journal/wiki/History)

</td>
<td width="33%" valign="top">

**Developing**

Run it, understand it, change it.

- [Development](https://github.com/TD99/trip-journal/wiki/Development)
- [Architecture](https://github.com/TD99/trip-journal/wiki/Architecture)
- [Security model](https://github.com/TD99/trip-journal/wiki/Security-model)
- [Theming](https://github.com/TD99/trip-journal/wiki/Theming)
- [Releases and deployment](https://github.com/TD99/trip-journal/wiki/Releases-and-deployment)
- [Infrastructure](https://github.com/TD99/trip-journal/wiki/Infrastructure)

</td>
</tr>
</table>

## Architecture

```mermaid
flowchart BT
  pwa["<b>PWA</b><br>React · TypeScript · Vite"]:::app
  subgraph firebase ["Firebase"]
    direction LR
    hosting["<b>Hosting</b><br>serves the app"]:::cloud
    auth["<b>Authentication</b><br>Google sign-in"]:::cloud
    db[("Firestore<br>+ security rules")]:::cloud
  end
  pwa <--> hosting
  pwa <--> auth
  pwa <--> db
  actions(["<b>GitHub Actions</b><br>test, release, deploy"]):::delivery --> firebase
  tofu(["<b>OpenTofu</b><br>declares the project"]):::delivery -.-> firebase

```

## Run it locally

**1. Install.** [Mise-en-place](https://github.com/jdx/mise) is used as a wrapper around Node, npm, Vite and OpenTofu.

```powershell
mise trust
mise install
mise run setup
```

**2. Start the emulators.** They come up filled with a demo trip.

```powershell
mise run emulators
```

**3. Start the app** in a second terminal, then open http://localhost:5173 and sign in with **Local test**.

```powershell
mise run dev
```

The demo trip is the made-up one in `seed/sample.json`. If `seed/sample.local.json` exists, it is used instead. Git ignores it.

Here are some more commands:

| Command                                       | What it does                                                            |
| :-------------------------------------------- | :---------------------------------------------------------------------- |
| `mise run check`                              | Everything CI checks, apart from the database rules                     |
| `mise run rules`                              | Database rules against their own emulator (stop the running ones first) |
| `npm run seed -- --organizer you@example.com` | Fill the local emulator again                                           |

## How it works

### Voting

|                           |                                                                                                                                       |
| :------------------------ | :------------------------------------------------------------------------------------------------------------------------------------ |
| **One vote, always open** | Everyone swipes the same list: yes, no, must-do (swipe up) or skip. New ideas appear in every deck. There are no rounds or deadlines. |
| **Support**               | (yes + must-do) / people counted. Must-do breaks ties, then fewer noes. A missing answer is never a no.                               |
| **Ready to discuss**      | At least 75% answered and 60% said yes, must-do or no, rounded up.                                                                    |
| **Changed ideas**         | A change to price, booking, season, area or category makes a new idea version, which puts the card back in people's decks.            |

### People and dates

|                                     |                                                                                                                                                                                            |
| :---------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Not coming hides, never deletes** | That traveller's days, votes and notes leave the group views and return if the answer changes. Until then they cannot add new ones in the app. This is a display rule, not a security one. |
| **Groups**                          | Only change who is counted. "There for" a route stop means at least one free or tentative day in that block.                                                                               |
| **Dates**                           | Stored as `YYYY-MM-DD` at the destination and never converted. You count as there from the day you land through the day you fly home.                                                      |

### Themes

Automatic (light or dark, like the device; the default), Light, Dark, Retro and Pixel art, chosen per device in the account menu. All of them come out of one theme engine; [the wiki](https://github.com/TD99/trip-journal/wiki/Theming) shows how to add another.

### Sharing

|                                  |                                                                                                |
| :------------------------------- | :--------------------------------------------------------------------------------------------- |
| **No approval step**             | Organizers and editors can add, edit, remove and restore ideas.                                |
| **Everything written is shared** | Notes are visible to everyone on the trip; organizers and editors can edit the planning notes. |

## Data and security

> [!IMPORTANT]
> Everything is denied unless `firestore.rules` allows it: a verified Google identity that is on the trip's allowlist. Being an admin opens no trip.

| Per trip                                        | Organizer | Helper | Editor | Viewer |
| :---------------------------------------------- | :-------: | :----: | :----: | :----: |
| Days, votes, "are you coming?", being counted   |    ✅     |   —    |   ✅   |   ✅   |
| Notes                                           |    ✅     |   ✅   |   ✅   |   ✅   |
| Edit route, ideas, decisions and planning notes |    ✅     |   ✅   |   ✅   |   —    |
| Manage people, roles and trip details           |    ✅     |   ✅   |   —    |   —    |

| In the app   | Can                                                                          |
| :----------- | :--------------------------------------------------------------------------- |
| Admin        | Use the admin center: people, roles, access requests, blocking. Start trips. |
| Collaborator | Start trips and invite people to them.                                       |
| User         | Take part in the trips they are invited to.                                  |
| Not invited  | Ask for access. An invitation to the app or to a trip lets someone in.       |

- **Admins add themselves to a trip openly.** They join as helper; the organizers are told, and it is written to the trip's history and the app's log. Until then they see its name, organizers and size, and its guest list.
- **Permanent admins** are named by the `PERMANENT_ADMINS` secret of the `application` environment (comma-separated Google addresses) and written into the rules at each deploy. Nobody can demote, block or remove them. Set the first one with `gh secret set PERMANENT_ADMINS --env application`; all other admins are made in the admin center.
- **Your answers are yours.** Nobody can write another person's availability, votes or notes. Organizers can set another person's role, RSVP and sign-in email.
- **Emails stay private.** They live in an organizer-only allowlist; travellers see names and pictures. A person can be listed without an email and given one later.
- **History is kept.** Every saved idea keeps a version entry.

## App-wide settings

Admins change these under **Admin center > Settings**. They apply without a release and are logged.

| Setting        | Default                  | What it does                                                                                                    |
| :------------- | :----------------------- | :-------------------------------------------------------------------------------------------------------------- |
| Updates        | On launch                | **On launch** installs a new version while the app starts. **Ask first** shows what is new and waits for a yes. |
| Oldest version | Any                      | Older copies update on launch, whatever the setting above says.                                                 |
| Announcement   | None                     | A short message at the top of the app, until a chosen day.                                                      |
| Maintenance    | Off                      | The app can be read but not changed. The database rules refuse every write except these settings and their log. |
| Requests       | On                       | Whether someone who is not invited can ask to join.                                                             |
| Starting trips | Admins and collaborators | Or admins only.                                                                                                 |

**How updates are held back.** A browser switches to a new service worker by itself once the app is closed. So each build's worker has a name of its own (`sw-<build>.js`), and the browser finds no change to the one it has. The page reads `/version.json`, and registers the new worker only when the settings or the person say so. `sw.js` is still written for copies from before this.

## Trip data

Load it into a project once, from your own machine, with `GOOGLE_APPLICATION_CREDENTIALS` pointing at a key kept outside this folder:

```powershell
npm run seed -- --organizer you@example.com --project your-project --file seed/sample.local.json
```

Then invite travellers under **Organize > People**. No email is sent; tell them the address.

## Delivery and infrastructure

### From pull request to live site

```mermaid
flowchart LR
  pr["Pull request<br>types, tests, rules"]:::step --> main["Push to main<br>release PR updated"]:::step --> rel["Release merged<br>tagged and logged"]:::step --> live["Deployed<br>to the live site"]:::live
```

| Event                           | What happens                                                                                               |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Pull request                    | Types, tests, build and rules tests                                                                        |
| Push to `main`                  | The same checks, then the release pull request is updated                                                  |
| Release pull request merged     | Version tagged, release notes written, deployed to the **application** environment once the owner approves |
| **Deploy** workflow run by hand | Any earlier tag goes back to the live site (rollback)                                                      |

Versions follow [Semantic Versioning](https://semver.org) and are worked out from [Conventional Commits](https://www.conventionalcommits.org). See [CONTRIBUTING.md](CONTRIBUTING.md).

<details>
<summary><b>Infrastructure: OpenTofu, state and one-time setup</b> (click to expand)</summary>

<table>
<tr>
<td>

The Google project and the GitHub repository settings are declared in [`infra/`](infra), and managed with [OpenTofu](https://opentofu.org) through mise. Everything stays on the free Spark plan.

That covers who has access, what Actions may run, and security scanning. Branch protection and most scanning are free because the repository is public. The few settings OpenTofu cannot express are in [`infra/github-settings.json`](infra/github-settings.json). The files are named for what they manage: `google-*.tf` for the project and its sign-ins, `github-*.tf` and `github-*.json` for the repository.

The state is kept on a [Terrastate](https://github.com/webhippie/terrastate) server behind Cloudflare Access, and encrypted before it is sent.

**On GitHub.** A pull request that touches `infra/` gets the plan posted as a comment (**Infrastructure plan**), and merging it applies the change (**Infrastructure**, which can also be run by hand). A plan that destroys something is refused.

Planning runs the pull request's code with the infrastructure sign-ins. The owner's pull requests go straight ahead; anyone else's wait until the owner approves them.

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

The workflow signs in to Google as `github-infra`, which can change access grants and so can in effect do anything in the project. Only the `infrastructure` environment, which runs `main`'s workflows alone, may use it.

What has to be done by hand, once:

1. **Sign-in.** In the Firebase console enable **Authentication > Google** (managing it from code needs the Blaze plan). For a custom domain, add it to the authorised domains and add `https://<domain>/__/auth/handler` as a redirect URI of the OAuth web client.
2. **DNS** for a custom domain: the records Firebase Hosting asks for.
3. **Release app.** So release pull requests run their checks without waiting for approval, [create a GitHub App](https://github.com/settings/apps/new) with repository permissions **Contents**, **Issues** and **Pull requests** (read and write), install it on the repository, put its Client ID in `release_app_client_id` and set the secret `RELEASE_APP_PRIVATE_KEY`.
4. **Infrastructure app.** A second app with repository permissions **Administration**, **Environments** and **Variables** (read and write) and **Actions** (read only), installed on the repository. Put its Client ID in `infra_app_client_id`.
5. **Secrets** on the `infrastructure` environment: `TF_STATE_PASSPHRASE`, `INFRA_APP_PRIVATE_KEY`, `TERRASTATE_ADDRESS`, `TERRASTATE_ACCESS_USERNAME`, `TERRASTATE_ACCESS_PASSWORD`, `CF_ACCESS_CLIENT_ID` and `CF_ACCESS_CLIENT_SECRET`.

A brand new project must first exist in Google Cloud, and `serviceusage.googleapis.com` and `cloudresourcemanager.googleapis.com` must be enabled on it.

</td>
</tr>
</table>

</details>

## License

[PolyForm Noncommercial 1.0.0](LICENSE)

| You may                                                | You must                                                          | You may not         |
| :----------------------------------------------------- | :---------------------------------------------------------------- | :------------------ |
| Use, change and share it for any noncommercial purpose | Carry the license and its `Required Notice` credit line on copies | Use it commercially |

Photos, fonts and third-party libraries keep their own licenses.
