export const ROOM_CODE_LENGTH = 4;
export const MAX_PLAYERS_PER_ROOM = 20;
export const MIN_NICKNAME_LENGTH = 3;
export const MAX_NICKNAME_LENGTH = 20;

/** Abeceda bez vizuálně zaměnitelných znaků (0/O, 1/I/L). */
const ROOM_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/** 20 dobře odlišitelných barev pro piny a avatary hráčů na výsledkové mapě. */
export const PLAYER_COLORS = [
  '#38bdf8', // sky
  '#f43f5e', // rose
  '#a855f7', // purple
  '#f59e0b', // amber
  '#ec4899', // pink
  '#6366f1', // indigo
  '#14b8a6', // teal
  '#f97316', // orange
  '#84cc16', // lime
  '#06b6d4', // cyan
  '#e11d48', // crimson
  '#8b5cf6', // violet
  '#eab308', // yellow
  '#22c55e', // green
  '#3b82f6', // blue
  '#d946ef', // fuchsia
  '#fb7185', // light rose
  '#2dd4bf', // light teal
  '#fb923c', // light orange
  '#c084fc', // light purple
] as const;

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i += 1) {
    const idx = Math.floor(Math.random() * ROOM_CODE_ALPHABET.length);
    code += ROOM_CODE_ALPHABET[idx];
  }
  return code;
}

export function normalizeRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, ROOM_CODE_LENGTH);
}

export function pickPlayerColor(usedColors: string[]): string {
  const usedSet = new Set(usedColors);
  const unused = PLAYER_COLORS.find((color) => !usedSet.has(color));
  if (unused) return unused;
  return PLAYER_COLORS[usedColors.length % PLAYER_COLORS.length];
}

export function getPlayerInitials(nickname: string): string {
  const cleaned = nickname.trim();
  if (!cleaned) return '?';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}
