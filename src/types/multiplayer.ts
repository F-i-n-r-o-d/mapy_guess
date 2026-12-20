import type { GameFilters, GameLocation, GameMode, LatLng, RegionCode } from './game';

/** V multiplayeru nepovolujeme neomezený čas – max 2 minuty. */
export type MultiplayerTimeLimitSeconds = 30 | 60 | 120;

export type RoomPhase = 'lobby' | 'playing' | 'result' | 'summary';

export interface RoomSettings {
  regionCode: RegionCode;
  gameMode: GameMode;
  timeLimitSeconds: MultiplayerTimeLimitSeconds;
  roundsCount: number;
  filters: GameFilters;
}

export interface RoomPlayer {
  uid: string;
  nickname: string;
  color: string;
  isHost: boolean;
  joinedAtMs: number;
}

export interface PlayerRoundGuess {
  id: string;
  gameNumber: number;
  roundIndex: number;
  uid: string;
  nickname: string;
  guess: LatLng | null;
  /** `true`, pokud hráč ručně potvrdil tlačítkem Hádat / Mezerníkem. */
  confirmed: boolean;
  /** `true`, pokud bylo kolo ukončeno vypršením času / moderátorem bez ručního potvrzení. */
  timedOut: boolean;
  distanceKm: number | null;
  distanceScore: number;
  timeBonus: number;
  score: number;
  elapsedSeconds: number;
}

export interface MultiplayerRoom {
  code: string;
  hostUid: string;
  /** `true` = host (učitel) nehádá, nefiguruje v tabulce, jen ovládá průběh a sleduje hráče. */
  hostIsModeratorOnly: boolean;
  phase: RoomPhase;
  /** Pořadové číslo hry v rámci stejné stálé místnosti (1, 2, 3…). */
  gameNumber: number;
  settings: RoomSettings;
  roundLocations: GameLocation[];
  currentRoundIndex: number;
  roundStartedAtMs: number | null;
  roundEndsAtMs: number | null;
  maxPlayers: number;
  createdAtMs: number;
}

export interface LeaderboardRow {
  rank: number;
  uid: string;
  nickname: string;
  color: string;
  isHost: boolean;
  totalScore: number;
  totalDistanceScore: number;
  totalTimeBonus: number;
  roundsGuessed: number;
  averageDistanceKm: number | null;
  currentRoundGuess: PlayerRoundGuess | null;
}
