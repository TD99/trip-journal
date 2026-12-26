# Trip Journal

A private, mobile-first PWA for planning a group holiday: who can come and when, what people actually want to do, and what is still undecided. First trip: Sample trip.

## Run it locally

Needs Node 22+ and Java 21+ (for the Firebase emulators). No Firebase account needed.

```powershell
npm install
```
```powershell
npm run emulators
```
In a second terminal, seed demo data (use your own Google address as organizer), then start the app:
```powershell
npm run seed -- --organizer you@gmail.com --demo
```
```powershell
npm run dev
```
Open http://localhost:5173 and use **Local test account** to sign in as yourself, `ana@example.com`, `ben@example.com`, or any uninvited address.

```powershell
npm test
```
```powershell
npm run test:rules
```
`test:rules` starts its own emulator, so stop `npm run emulators` first.

## Go live (Spark plan, no billing)

1. In the Firebase console create a project (stay on Spark), add a Web app, enable **Authentication > Google**, and create a **Firestore** database.
2. Copy `.env.example` to `.env.local` and fill it in. Keep the auth domain on `your-project.web.app` so sign-in works in the installed app.
3. In the Google Cloud console, add `https://your-project.web.app/__/auth/handler` as an authorised redirect URI of the OAuth web client.
4. Point the CLI at the project, then build and deploy the app, rules and index:
```powershell
npx firebase login
```
```powershell
npx firebase use --add
```
```powershell
npm run deploy
```
After the first time, `npm run deploy -- "What changed"` tests, builds, commits, pushes, deploys and checks the live sites in one go. Its project and site addresses are at the top of `scripts/deploy.mjs`.
5. Import the Alps data once, from your own machine. Set `GOOGLE_APPLICATION_CREDENTIALS` to a service account key kept **outside** this folder.
```powershell
npm run seed -- --organizer you@gmail.com --project your-project
```
Then invite travellers under **Organize > People**. No email is sent; tell them the address.

## Alps seed data

`seed/sample-trip.json` holds 179 ideas built from the group's three research documents, the draft route and the organizer's planning notes. All of them go straight onto the list. 104 have openly licensed Wikimedia photos; the rest show a drawn placeholder until someone adds one. Nothing is marked verified and no prices were invented.

## How it works

- **One vote, always open.** Everyone swipes the same list: yes, no, must-do (swipe up) or skip. New ideas appear in every deck. There are no rounds or deadlines.
- **Not coming hides, never deletes.** That traveller's days, votes and notes leave the group views and return if the answer changes. Until then they cannot add new ones in the app. This is a display rule, not a security one.
- **No approval step.** Organizers and editors can add, edit, remove and restore ideas.
- **Everything written is shared.** Notes are visible to everyone on the trip; the planning notes are also editable by everyone.
- **Support** = (yes + must-do) / people counted. Must-do breaks ties, then fewer noes. A missing answer is never a no.
- **Ready to discuss:** at least 75% answered and 60% said yes, must-do or no, rounded up.
- **Groups** only change who is counted. "There for Highmoor" means at least one free or flexible day in that block.
- A date is stored as `YYYY-MM-DD` at the destination and never converted. You count as there from the day you land through the day you fly home.
- A change to price, booking, season, area or category makes a new idea version, which puts the card back in people's decks.

## Data and security

Everything is denied unless `firestore.rules` allows it: a verified Google identity that is on the trip's allowlist, or a website admin. Roles per trip: **organizer** (everything, including people, roles and trip details), **editor** (takes part and edits the route, ideas, decisions and planning notes) and **viewer** (takes part, but changes nothing shared). Website admins (`admins/{email}`, written only from the console or a trusted script) have organizer rights on every trip and are the only ones who can start one. Nobody can write another person's availability, votes or notes; organizers can set another person's role, RSVP and sign-in email. Emails live in an organizer-only allowlist; travellers see names and pictures. A person can be listed without an email and given one later. Every saved idea keeps a version entry.

## Not in this version

Trip-specific custom categories, coordinates and maps, uploading photos, and the later features (Drive, itinerary, check-ins, journal). Every screen reads all ideas, which is fine for a few hundred. Undo covers the current session only; any answer can still be changed on the idea's page.
