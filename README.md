# Trip Journal

[![Release](https://github.com/TD99/japan-travel-destinations/actions/workflows/release.yml/badge.svg)](https://github.com/TD99/japan-travel-destinations/actions/workflows/release.yml)

A private, mobile-first PWA for planning a group holiday: who can come and when, what people actually want to do, and what is still undecided.

React, TypeScript and Vite, on Firebase (Authentication, Firestore, Hosting) within the free Spark plan.

## Run it locally

Needs Node 22+ and Java 25+ for the Firebase emulators. No Firebase account is needed.

```powershell
npm ci
```
Start the emulators; they come up filled with a demo trip:
```powershell
npm run emulators:demo
```
In a second terminal:
```powershell
npm run dev
```
Open http://localhost:5173 and use **Local test** to sign in.

The demo trip is the made-up one in `seed/sample.json`. If `data/private/seed.json` exists, it is used instead. That folder is ignored by git.

| Command | What it does |
|---|---|
| `npm run check` | Everything CI checks, apart from the database rules |
| `npm run test:rules` | Database rules against their own emulator (stop the running ones first) |
| `npm run seed -- --organizer you@example.com` | Fill the local emulator again |

## Delivery

| Event | What happens |
|---|---|
| Pull request | Types, tests, build and rules tests; a 7-day preview address if previews are on |
| Push to `main` | The same checks, then the release pull request is updated |
| Release pull request merged | Version tagged, changelog written, deployed to **production** |
| **Deploy** workflow run by hand | Any earlier tag goes back to production (rollback) |

Versions follow [Semantic Versioning](https://semver.org) and are worked out from [Conventional Commits](https://www.conventionalcommits.org). See [CONTRIBUTING.md](CONTRIBUTING.md).

A preview uses the production database, under the same sign-in and rules as the live site.

## Set up hosting once

1. In the Firebase console create a project (Spark), add a Web app, enable **Authentication > Google** and create a **Firestore** database.
2. In [Google Cloud Shell](https://shell.cloud.google.com), upload and run `scripts/setup-deploy-identity.sh <project-id> <owner/repo>`. It lets GitHub Actions deploy without a stored key.
3. In the repository, under **Settings > Environments**, give `production` and `preview` these variables:

| Variable | Value |
|---|---|
| `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` | The Web app's configuration |
| `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_SERVICE_ACCOUNT` | Printed by the script |
| `SITE_URL`, `VITE_CUSTOM_DOMAIN` | `production` only; the custom domain is optional |

4. So that release pull requests run their checks without waiting for approval, [create a GitHub App](https://github.com/settings/apps/new) with repository permissions **Contents**, **Issues** and **Pull requests** (read and write), install it on this repository, then set the repository variable `RELEASE_APP_CLIENT_ID` and the secret `RELEASE_APP_PRIVATE_KEY`.
5. Previews are off until the repository variable `PREVIEWS` is `true`.
6. For a custom domain, also add `https://<domain>/__/auth/handler` as an authorised redirect URI of the OAuth web client.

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
