import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { ensureSignedInUser, getFirestoreDb } from '../lib/firebase';
import type { GameLocation, LatLng } from '../types/game';
import type {
  MultiplayerRoom,
  MultiplayerTimeLimitSeconds,
  PlayerRoundGuess,
  RoomPlayer,
  RoomSettings,
} from '../types/multiplayer';
import {
  generateRoomCode,
  MAX_NICKNAME_LENGTH,
  MAX_PLAYERS_PER_ROOM,
  MIN_NICKNAME_LENGTH,
  normalizeRoomCode,
  pickPlayerColor,
} from '../utils/roomCode';

function requireDb() {
  const db = getFirestoreDb();
  if (!db) {
    throw new Error('Firebase Firestore není v tomto prostředí nakonfigurován.');
  }
  return db;
}

/**
 * Deduplikuje a náhodně zamíchá unikátní sadu `count` lokací (bez opakování v jedné hře).
 */
export function pickUniqueLocationsForRoom(
  pool: GameLocation[],
  count: number,
): GameLocation[] {
  const uniqueById = new Map<string, GameLocation>();
  for (const loc of pool) {
    if (!uniqueById.has(loc.id)) {
      uniqueById.set(loc.id, loc);
    }
  }

  const shuffled = Array.from(uniqueById.values());
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  return shuffled.slice(0, Math.min(count, shuffled.length));
}

/** Odstraní `undefined` pole před zápisem do Firestore (Firestore `undefined` odmítá). */
function sanitizeLocationForFirestore(loc: GameLocation): Record<string, unknown> {
  const clean: Record<string, unknown> = {
    id: loc.id,
    countryCode: loc.countryCode,
    name: loc.name,
    regionName: loc.regionName,
    environment: loc.environment,
    difficulty: loc.difficulty,
    isInhabited: loc.isInhabited,
    tags: loc.tags,
    status: loc.status,
    lat: loc.lat,
    lng: loc.lng,
  };
  if (loc.districtName) clean.districtName = loc.districtName;
  if (loc.pano) clean.pano = loc.pano;
  if (typeof loc.heading === 'number') clean.heading = loc.heading;
  if (typeof loc.pitch === 'number') clean.pitch = loc.pitch;
  if (typeof loc.fov === 'number') clean.fov = loc.fov;
  return clean;
}

export function validateNickname(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length < MIN_NICKNAME_LENGTH) {
    throw new Error(`Přezdívka musí mít alespoň ${MIN_NICKNAME_LENGTH} znaky.`);
  }
  if (trimmed.length > MAX_NICKNAME_LENGTH) {
    throw new Error(`Přezdívka může mít nejvýše ${MAX_NICKNAME_LENGTH} znaků.`);
  }
  return trimmed;
}

export function buildGuessDocId(gameNumber: number, roundIndex: number, uid: string): string {
  return `g${gameNumber}_r${roundIndex}_${uid}`;
}

function toMillis(value: unknown): number | null {
  if (typeof value === 'number') return value;
  if (value instanceof Timestamp) return value.toMillis();
  if (value && typeof value === 'object' && 'toMillis' in value && typeof (value as { toMillis: () => number }).toMillis === 'function') {
    return (value as { toMillis: () => number }).toMillis();
  }
  return null;
}

function mapRoomSnapshot(code: string, data: Record<string, unknown>): MultiplayerRoom {
  const settings = data.settings as RoomSettings;
  const roundLocations = Array.isArray(data.roundLocations)
    ? (data.roundLocations as GameLocation[])
    : [];

  return {
    code,
    hostUid: String(data.hostUid ?? ''),
    hostIsModeratorOnly: Boolean(data.hostIsModeratorOnly),
    phase:
      data.phase === 'playing' || data.phase === 'result' || data.phase === 'summary'
        ? data.phase
        : 'lobby',
    gameNumber: typeof data.gameNumber === 'number' ? data.gameNumber : 1,
    settings,
    roundLocations,
    currentRoundIndex: typeof data.currentRoundIndex === 'number' ? data.currentRoundIndex : 0,
    roundStartedAtMs: toMillis(data.roundStartedAtMs) ?? toMillis(data.roundStartedAt),
    roundEndsAtMs: typeof data.roundEndsAtMs === 'number' ? data.roundEndsAtMs : null,
    maxPlayers: typeof data.maxPlayers === 'number' ? data.maxPlayers : MAX_PLAYERS_PER_ROOM,
    createdAtMs: toMillis(data.createdAtMs) ?? toMillis(data.createdAt) ?? Date.now(),
  };
}

function mapPlayerSnapshot(uid: string, data: Record<string, unknown>): RoomPlayer {
  return {
    uid,
    nickname: typeof data.nickname === 'string' ? data.nickname : 'Hráč',
    color: typeof data.color === 'string' ? data.color : '#38bdf8',
    isHost: Boolean(data.isHost),
    joinedAtMs: toMillis(data.joinedAtMs) ?? toMillis(data.joinedAt) ?? Date.now(),
  };
}

function mapGuessSnapshot(id: string, data: Record<string, unknown>): PlayerRoundGuess {
  const rawGuess = data.guess as { lat?: number; lng?: number } | null | undefined;
  const guess: LatLng | null =
    rawGuess && typeof rawGuess.lat === 'number' && typeof rawGuess.lng === 'number'
      ? { lat: rawGuess.lat, lng: rawGuess.lng }
      : null;

  return {
    id,
    gameNumber: typeof data.gameNumber === 'number' ? data.gameNumber : 1,
    roundIndex: typeof data.roundIndex === 'number' ? data.roundIndex : 0,
    uid: String(data.uid ?? ''),
    nickname: typeof data.nickname === 'string' ? data.nickname : 'Hráč',
    guess,
    confirmed: Boolean(data.confirmed),
    timedOut: Boolean(data.timedOut),
    distanceKm: typeof data.distanceKm === 'number' ? data.distanceKm : null,
    distanceScore: typeof data.distanceScore === 'number' ? data.distanceScore : 0,
    timeBonus: typeof data.timeBonus === 'number' ? data.timeBonus : 0,
    score: typeof data.score === 'number' ? data.score : 0,
    elapsedSeconds: typeof data.elapsedSeconds === 'number' ? data.elapsedSeconds : 0,
  };
}

/**
 * Založí novou multiplayerovou místnost s unikátním 4znakovým kódem.
 */
export async function createMultiplayerRoom(params: {
  settings: RoomSettings;
  filteredPool: GameLocation[];
  hostIsModeratorOnly: boolean;
  hostNickname?: string;
}): Promise<{ code: string; uid: string }> {
  const db = requireDb();
  const user = await ensureSignedInUser();

  const sanitizedNickname = params.hostIsModeratorOnly
    ? null
    : validateNickname(params.hostNickname ?? '');

  const roundLocations = pickUniqueLocationsForRoom(
    params.filteredPool,
    params.settings.roundsCount,
  );
  if (roundLocations.length === 0) {
    throw new Error('Pro zvolené filtry nejsou k dispozici žádné lokace.');
  }

  // Najde volný 4znakový kód
  let code = '';
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const candidate = generateRoomCode();
    const existing = await getDoc(doc(db, 'rooms', candidate));
    if (!existing.exists()) {
      code = candidate;
      break;
    }
  }
  if (!code) {
    throw new Error('Nepodařilo se vygenerovat volný kód místnosti. Zkus to prosím znovu.');
  }

  const nowMs = Date.now();
  await setDoc(doc(db, 'rooms', code), {
    code,
    hostUid: user.uid,
    hostIsModeratorOnly: params.hostIsModeratorOnly,
    phase: 'lobby',
    gameNumber: 1,
    settings: {
      ...params.settings,
      roundsCount: roundLocations.length,
    },
    roundLocations: roundLocations.map(sanitizeLocationForFirestore),
    currentRoundIndex: 0,
    roundStartedAt: null,
    roundStartedAtMs: null,
    roundEndsAtMs: null,
    maxPlayers: MAX_PLAYERS_PER_ROOM,
    createdAt: serverTimestamp(),
    createdAtMs: nowMs,
    updatedAt: serverTimestamp(),
  });

  // Pokud host hraje společně se všemi, zapíšeme ho rovnou i jako hráče
  if (!params.hostIsModeratorOnly && sanitizedNickname) {
    await setDoc(doc(db, 'rooms', code, 'players', user.uid), {
      uid: user.uid,
      nickname: sanitizedNickname,
      color: pickPlayerColor([]),
      isHost: true,
      joinedAt: serverTimestamp(),
      joinedAtMs: nowMs,
    });
  }

  return { code, uid: user.uid };
}

/**
 * Ověří existenci místnosti a připojí hráče (funguje v lobby i jako pozdní připojení během hry).
 */
export async function joinMultiplayerRoom(
  rawCode: string,
  rawNickname: string,
): Promise<{ code: string; uid: string }> {
  const db = requireDb();
  const code = normalizeRoomCode(rawCode);
  if (code.length < 4) {
    throw new Error('Zadej celý 4znakový kód místnosti.');
  }

  const nickname = validateNickname(rawNickname);
  const user = await ensureSignedInUser();

  const roomSnap = await getDoc(doc(db, 'rooms', code));
  if (!roomSnap.exists()) {
    throw new Error(`Místnost s kódem „${code}“ neexistuje.`);
  }

  const room = mapRoomSnapshot(code, roomSnap.data());
  const playersSnap = await getDocs(collection(db, 'rooms', code, 'players'));
  const existingPlayers: RoomPlayer[] = [];
  playersSnap.forEach((pSnap) => {
    existingPlayers.push(mapPlayerSnapshot(pSnap.id, pSnap.data()));
  });

  const alreadyJoined = existingPlayers.find((p) => p.uid === user.uid);
  if (!alreadyJoined && existingPlayers.length >= room.maxPlayers) {
    throw new Error(`Místnost je už plná (limit je ${room.maxPlayers} hráčů).`);
  }

  const lowerNick = nickname.toLowerCase();
  const duplicateNick = existingPlayers.find(
    (p) => p.uid !== user.uid && p.nickname.toLowerCase() === lowerNick,
  );
  if (duplicateNick) {
    throw new Error(`Přezdívka „${nickname}“ už v místnosti je. Zvol prosím jinou.`);
  }

  const color = alreadyJoined?.color ?? pickPlayerColor(existingPlayers.map((p) => p.color));

  await setDoc(
    doc(db, 'rooms', code, 'players', user.uid),
    {
      uid: user.uid,
      nickname,
      color,
      isHost: room.hostUid === user.uid,
      joinedAt: serverTimestamp(),
      joinedAtMs: alreadyJoined?.joinedAtMs ?? Date.now(),
    },
    { merge: true },
  );

  return { code, uid: user.uid };
}

export async function kickPlayerFromRoom(code: string, playerUid: string): Promise<void> {
  const db = requireDb();
  await deleteDoc(doc(db, 'rooms', code, 'players', playerUid));
}

export async function startMultiplayerGame(
  code: string,
  timeLimitSeconds: MultiplayerTimeLimitSeconds,
): Promise<void> {
  const db = requireDb();
  const nowMs = Date.now();
  await updateDoc(doc(db, 'rooms', code), {
    phase: 'playing',
    currentRoundIndex: 0,
    roundStartedAt: serverTimestamp(),
    roundStartedAtMs: nowMs,
    roundEndsAtMs: nowMs + timeLimitSeconds * 1000,
    updatedAt: serverTimestamp(),
  });
}

export async function endMultiplayerRound(code: string): Promise<void> {
  const db = requireDb();
  await updateDoc(doc(db, 'rooms', code), {
    phase: 'result',
    roundEndsAtMs: null,
    updatedAt: serverTimestamp(),
  });
}

export async function advanceMultiplayerRound(
  code: string,
  nextRoundIndex: number,
  totalRounds: number,
  timeLimitSeconds: MultiplayerTimeLimitSeconds,
): Promise<void> {
  const db = requireDb();

  if (nextRoundIndex >= totalRounds) {
    await updateDoc(doc(db, 'rooms', code), {
      phase: 'summary',
      roundEndsAtMs: null,
      updatedAt: serverTimestamp(),
    });
    return;
  }

  const nowMs = Date.now();
  await updateDoc(doc(db, 'rooms', code), {
    phase: 'playing',
    currentRoundIndex: nextRoundIndex,
    roundStartedAt: serverTimestamp(),
    roundStartedAtMs: nowMs,
    roundEndsAtMs: nowMs + timeLimitSeconds * 1000,
    updatedAt: serverTimestamp(),
  });
}

/**
 * Spustí další hru v té samé stálé místnosti (stejný kód, stejní hráči, nová sada lokací, `gameNumber + 1`).
 */
export async function startNextGameInRoom(params: {
  code: string;
  nextGameNumber: number;
  settings: RoomSettings;
  filteredPool: GameLocation[];
  startImmediately: boolean;
}): Promise<void> {
  const db = requireDb();
  const nextLocations = pickUniqueLocationsForRoom(
    params.filteredPool,
    params.settings.roundsCount,
  );
  if (nextLocations.length === 0) {
    throw new Error('Pro zvolené filtry nejsou k dispozici žádné lokace.');
  }

  const nowMs = Date.now();
  await updateDoc(doc(db, 'rooms', params.code), {
    gameNumber: params.nextGameNumber,
    phase: params.startImmediately ? 'playing' : 'lobby',
    settings: {
      ...params.settings,
      roundsCount: nextLocations.length,
    },
    roundLocations: nextLocations.map(sanitizeLocationForFirestore),
    currentRoundIndex: 0,
    roundStartedAt: params.startImmediately ? serverTimestamp() : null,
    roundStartedAtMs: params.startImmediately ? nowMs : null,
    roundEndsAtMs: params.startImmediately
      ? nowMs + params.settings.timeLimitSeconds * 1000
      : null,
    updatedAt: serverTimestamp(),
  });
}

export async function submitPlayerRoundGuess(
  code: string,
  payload: Omit<PlayerRoundGuess, 'id'>,
): Promise<void> {
  const db = requireDb();
  const guessId = buildGuessDocId(payload.gameNumber, payload.roundIndex, payload.uid);

  await setDoc(doc(db, 'rooms', code, 'guesses', guessId), {
    gameNumber: payload.gameNumber,
    roundIndex: payload.roundIndex,
    uid: payload.uid,
    nickname: payload.nickname,
    guess: payload.guess ? { lat: payload.guess.lat, lng: payload.guess.lng } : null,
    confirmed: payload.confirmed,
    timedOut: payload.timedOut,
    distanceKm: payload.distanceKm,
    distanceScore: payload.distanceScore,
    timeBonus: payload.timeBonus,
    score: payload.score,
    elapsedSeconds: payload.elapsedSeconds,
    submittedAt: serverTimestamp(),
  });
}

export function subscribeToRoom(
  code: string,
  onData: (room: MultiplayerRoom | null) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  const db = requireDb();
  return onSnapshot(
    doc(db, 'rooms', code),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(mapRoomSnapshot(code, snap.data()));
    },
    (err) => onError(err),
  );
}

export function subscribeToRoomPlayers(
  code: string,
  onData: (players: RoomPlayer[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  const db = requireDb();
  return onSnapshot(
    collection(db, 'rooms', code, 'players'),
    (snap) => {
      const players: RoomPlayer[] = [];
      snap.forEach((docSnap) => {
        players.push(mapPlayerSnapshot(docSnap.id, docSnap.data()));
      });
      players.sort((a, b) => a.joinedAtMs - b.joinedAtMs);
      onData(players);
    },
    (err) => onError(err),
  );
}

export function subscribeToGameGuesses(
  code: string,
  gameNumber: number,
  onData: (guesses: PlayerRoundGuess[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  const db = requireDb();
  const q = query(
    collection(db, 'rooms', code, 'guesses'),
    where('gameNumber', '==', gameNumber),
  );
  return onSnapshot(
    q,
    (snap) => {
      const guesses: PlayerRoundGuess[] = [];
      snap.forEach((docSnap) => {
        guesses.push(mapGuessSnapshot(docSnap.id, docSnap.data()));
      });
      onData(guesses);
    },
    (err) => onError(err),
  );
}
