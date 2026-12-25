/**
 * One-time move to the organizer / editor / viewer roles. Safe to run again.
 * Former "creators" become website admins and every "member" becomes an editor.
 *
 *   GOOGLE_APPLICATION_CREDENTIALS=<key.json> node scripts/migrate-roles.mjs <project-id>
 */
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const projectId = process.argv[2];
if (!projectId) throw new Error('Pass the Firebase project id.');
initializeApp({ projectId, credential: applicationDefault() });
const db = getFirestore();

for (const creator of (await db.collection('creators').get()).docs) {
  await db.collection('admins').doc(creator.id).set({});
  await creator.ref.delete();
  console.log('website admin:', creator.id);
}
for (const trip of (await db.collection('trips').get()).docs) {
  for (const name of ['access', 'members']) {
    const old = await trip.ref.collection(name).where('role', '==', 'member').get();
    await Promise.all(old.docs.map((d) => d.ref.update({ role: 'editor' })));
    console.log(`${trip.id}/${name}: ${old.size} now editor`);
  }
}
