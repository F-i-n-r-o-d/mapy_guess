/**
 * Kurátorský seznam zábavných českých přezdívek pro multiplayer (všechny 3–20 znaků).
 * Držíme je přímo na frontendu -> 0 Firestore čtení navíc a okamžité předvyplnění.
 */
export const CZECH_NICKNAMES: readonly string[] = [
  'Horský Rys',
  'Bystrý Sokol',
  'Obézní Svišť',
  'Toulavý Kamzík',
  'Mazaná Liška',
  'Šumavský Vlk',
  'Krkonošský Medvěd',
  'Ztracený Kompas',
  'Noční Sova',
  'Polární Liška',
  'Divoký Bobr',
  'Ostrý Jestřáb',
  'Lesní Skřítek',
  'Šílený Kartograf',
  'Český Poutník',
  'Zlatý Orel',
  'Bludný Kořen',
  'Veselý Jezevec',
  'Jizerský Jelen',
  'Pálavský Král',
  'Rychlý Výr',
  'Horská Koza',
  'Modrý Ledňáček',
  'Tichý Kormorán',
  'Svižný Zajíc',
  'Chytrý Havran',
  'Skalní Muflon',
  'Zvědavý Sysel',
  'Dálniční Střela',
  'Mlsná Veverka',
  'Silniční Želva',
  'Stříbrný Pstruh',
  'Pohodový Klokan',
  'Chromý Kůň',
  'Toulavý Pes',
  'Smradlavý Skunk',
  'Jeskynní Přízrak',
  'Turistická Koza',
  'Pardubický Perníček',
];

/**
 * Vybere náhodnou českou přezdívku (volitelně mimo seznam už obsazených přezdívek).
 */
export function generateRandomCzechNickname(exclude: string[] = []): string {
  const excludedLower = new Set(exclude.map((n) => n.trim().toLowerCase()));
  const candidates = CZECH_NICKNAMES.filter((n) => !excludedLower.has(n.toLowerCase()));
  const pool = candidates.length > 0 ? candidates : CZECH_NICKNAMES;

  const picked = pool[Math.floor(Math.random() * pool.length)];
  if (candidates.length === 0 && exclude.length > 0) {
    // Pokud by bylo obsazeno všech 32 přezdívek, doplní krátké číslo
    const num = Math.floor(10 + Math.random() * 89);
    return `${picked.slice(0, 17)} ${num}`;
  }

  return picked;
}
