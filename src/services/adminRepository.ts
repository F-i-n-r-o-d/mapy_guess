import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { getFirestoreDb } from '../lib/firebase';
import type { GameLocation, LocationStatus, LocationTag } from '../types/game';
import { DEFAULT_LOCATION_TAGS, normalizeTagSlug } from '../utils/tags';
import { invalidateLocationsCache } from './locationsRepository';

function requireDb() {
  const db = getFirestoreDb();
  if (!db) {
    throw new Error('Firebase Firestore není v tomto prostředí nakonfigurován.');
  }
  return db;
}

export function buildLocationId(countryCode: string, name: string): string {
  const slug = normalizeTagSlug(name).slice(0, 36) || 'lokace';
  const suffix = Date.now().toString(36).slice(-5);
  return `${countryCode.toLowerCase()}-${slug}-${suffix}`;
}

/**
 * Načte VŠECHNY lokace z Firestore (včetně pending/rejected) – vyžaduje oprávnění admina v firestore.rules.
 */
export async function fetchAllLocationsAdmin(): Promise<GameLocation[]> {
  const db = requireDb();
  const snapshot = await getDocs(collection(db, 'locations'));

  const items: GameLocation[] = [];
  snapshot.forEach((docSnap) => {
    const data = docSnap.data();
    items.push({
      id: docSnap.id,
      countryCode: typeof data.countryCode === 'string' ? data.countryCode : 'CZ',
      name: typeof data.name === 'string' ? data.name : docSnap.id,
      regionName: typeof data.regionName === 'string' ? data.regionName : '',
      districtName: typeof data.districtName === 'string' ? data.districtName : '',
      pano: typeof data.pano === 'string' ? data.pano : undefined,
      environment:
        data.environment === 'city' ||
        data.environment === 'village' ||
        data.environment === 'mountains' ||
        data.environment === 'countryside'
          ? data.environment
          : 'countryside',
      difficulty:
        data.difficulty === 'easy' || data.difficulty === 'medium' || data.difficulty === 'hard'
          ? data.difficulty
          : 'medium',
      isInhabited: typeof data.isInhabited === 'boolean' ? data.isInhabited : true,
      tags: Array.isArray(data.tags)
        ? data.tags.filter((t): t is string => typeof t === 'string').map(normalizeTagSlug)
        : [],
      status:
        data.status === 'approved' || data.status === 'pending' || data.status === 'rejected'
          ? data.status
          : 'pending',
      source: data.source === 'curator' ? 'curator' : 'seed',
      createdAt: typeof data.createdAt === 'string' ? data.createdAt : undefined,
      lat: typeof data.lat === 'number' ? data.lat : 49.8175,
      lng: typeof data.lng === 'number' ? data.lng : 15.473,
      heading: typeof data.heading === 'number' ? data.heading : 0,
      pitch: typeof data.pitch === 'number' ? data.pitch : 0,
      fov: typeof data.fov === 'number' ? data.fov : 90,
    });
  });

  // Nejnovější lokace nahoře
  return items.sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
}

export async function saveLocationAdmin(
  location: Omit<GameLocation, 'id'> & { id?: string },
): Promise<GameLocation> {
  const db = requireDb();
  const id = location.id?.trim() || buildLocationId(location.countryCode, location.name);
  const nowIso = new Date().toISOString();

  const normalizedTags = Array.from(
    new Set(location.tags.map(normalizeTagSlug).filter(Boolean)),
  );

  const payload: Record<string, unknown> = {
    countryCode: location.countryCode,
    name: location.name.trim(),
    regionName: location.regionName.trim(),
    districtName: (location.districtName ?? '').trim(),
    environment: location.environment,
    difficulty: location.difficulty,
    isInhabited: location.isInhabited,
    tags: normalizedTags,
    status: location.status,
    source: location.source ?? 'curator',
    lat: Number(location.lat.toFixed(6)),
    lng: Number(location.lng.toFixed(6)),
    heading: location.heading ?? 0,
    pitch: location.pitch ?? 0,
    fov: location.fov ?? 90,
    createdAt: location.createdAt ?? nowIso,
    updatedAt: nowIso,
  };

  if (location.pano && location.pano.trim()) {
    payload.pano = location.pano.trim();
  }

  await setDoc(doc(db, 'locations', id), payload, { merge: true });
  invalidateLocationsCache();

  return {
    ...location,
    id,
    tags: normalizedTags,
    createdAt: payload.createdAt as string,
  };
}

export async function updateLocationStatusAdmin(
  id: string,
  status: LocationStatus,
): Promise<void> {
  const db = requireDb();
  await updateDoc(doc(db, 'locations', id), {
    status,
    updatedAt: new Date().toISOString(),
  });
  invalidateLocationsCache();
}

export async function deleteLocationAdmin(id: string): Promise<void> {
  const db = requireDb();
  await deleteDoc(doc(db, 'locations', id));
  invalidateLocationsCache();
}

/**
 * Načte číselník tagů z Firestore kolekce `tags` (se zálohou na výchozí sadu).
 */
export async function fetchTagsAdmin(): Promise<LocationTag[]> {
  const db = requireDb();
  const snapshot = await getDocs(collection(db, 'tags'));

  if (snapshot.empty) {
    return DEFAULT_LOCATION_TAGS;
  }

  const tags: LocationTag[] = [];
  snapshot.forEach((docSnap) => {
    const data = docSnap.data();
    const slug = normalizeTagSlug(typeof data.slug === 'string' ? data.slug : docSnap.id);
    const label = typeof data.label === 'string' && data.label.trim() ? data.label.trim() : slug;
    if (slug) {
      tags.push({ slug, label });
    }
  });

  return tags.sort((a, b) => a.label.localeCompare(b.label, 'cs'));
}

/**
 * Přidá nový tag do číselníku `tags`.
 * Hlídá kanonický slug (takže `Hlavní tah`, `hlavni_tah` i `hlavni-tah` vyhodnotí jako tentýž tag).
 */
export async function createTagAdmin(
  rawLabel: string,
  existingTags: LocationTag[],
): Promise<LocationTag> {
  const label = rawLabel.trim();
  const slug = normalizeTagSlug(label);

  if (!slug) {
    throw new Error('Zadej platný název tagu (alespoň jedno písmeno nebo číslo).');
  }

  const duplicate = existingTags.find((tag) => tag.slug === slug);
  if (duplicate) {
    throw new Error(`Tag se slugem „${slug}“ už v číselníku existuje jako „${duplicate.label}“.`);
  }

  const db = requireDb();
  await setDoc(doc(db, 'tags', slug), {
    slug,
    label,
    updatedAt: new Date().toISOString(),
  });

  return { slug, label };
}
