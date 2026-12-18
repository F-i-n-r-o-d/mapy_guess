import { readFileSync } from 'node:fs';
import { initializeApp } from 'firebase/app';
import { doc, getFirestore, setDoc } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: (process.env.VITE_FIREBASE_API_KEY ?? '').trim(),
  authDomain: (process.env.VITE_FIREBASE_AUTH_DOMAIN ?? '').trim(),
  projectId: (process.env.VITE_FIREBASE_PROJECT_ID ?? '').trim(),
  storageBucket: (process.env.VITE_FIREBASE_STORAGE_BUCKET ?? '').trim(),
  messagingSenderId: (process.env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? '').trim(),
  appId: (process.env.VITE_FIREBASE_APP_ID ?? '').trim(),
};

if (!firebaseConfig.apiKey || !firebaseConfig.projectId || !firebaseConfig.appId) {
  console.error('❌ Chybí proměnné VITE_FIREBASE_* v souboru .env.local.');
  console.error('   Doplň prosím konfiguraci z Firebase Console a zkus příkaz znovu.');
  process.exit(1);
}

const DEFAULT_TAGS = [
  { slug: 'silnice', label: 'Silnice' },
  { slug: 'hlavni-tah', label: 'Hlavní tah' },
  { slug: 'dalnice', label: 'Dálnice' },
  { slug: 'most', label: 'Most' },
  { slug: 'krizovatka', label: 'Křižovatka' },
  { slug: 'prehrada', label: 'Přehrada' },
  { slug: 'reka', label: 'Řeka' },
  { slug: 'les', label: 'Les' },
  { slug: 'horske-sedlo', label: 'Horské sedlo' },
];

const locationsRaw = readFileSync(new URL('../src/data/locations.json', import.meta.url), 'utf8');
const locations = JSON.parse(locationsRaw);

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const nowIso = new Date().toISOString();

async function seed() {
  console.log(`🚀 Nahrávám data do Firebase projektu: ${firebaseConfig.projectId}`);

  // 1. Číselník tagů (`tags`)
  for (const tag of DEFAULT_TAGS) {
    await setDoc(
      doc(db, 'tags', tag.slug),
      {
        slug: tag.slug,
        label: tag.label,
        updatedAt: nowIso,
      },
      { merge: true },
    );
  }
  console.log(`✅ Nahráno ${DEFAULT_TAGS.length} tagů do kolekce 'tags'.`);

  // 2. Schválené lokace (`locations`)
  for (const location of locations) {
    const { id, ...payload } = location;
    await setDoc(
      doc(db, 'locations', id),
      {
        ...payload,
        createdAt: payload.createdAt ?? nowIso,
        updatedAt: nowIso,
      },
      { merge: true },
    );
  }
  console.log(`✅ Nahráno ${locations.length} lokací do kolekce 'locations'.`);
  console.log('🎉 Hotovo! Nyní můžeš v Firebase Console zapnout finální bezpečnostní pravidla z firestore.rules.');
  process.exit(0);
}

seed().catch((error) => {
  console.error('❌ Seed selhal:', error?.message ?? error);
  if (error?.code === 'permission-denied') {
    console.error(
      'ℹ️  Zkontroluj, že máš během jednorázového seedu v Firestore Rules dočasně povolený zápis (Test mode), a po nahrání pravidla zase zamkni podle firestore.rules.',
    );
  }
  process.exit(1);
});
