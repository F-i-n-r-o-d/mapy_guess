import { useState, type FormEvent } from 'react';
import { ArrowLeft, Dices, Info, Loader2, LogIn, Users } from 'lucide-react';
import { joinMultiplayerRoom } from '../../services/multiplayerRepository';
import { generateRandomCzechNickname } from '../../utils/nicknames';
import {
  MAX_NICKNAME_LENGTH,
  MIN_NICKNAME_LENGTH,
  normalizeRoomCode,
  ROOM_CODE_LENGTH,
} from '../../utils/roomCode';

interface MultiplayerJoinScreenProps {
  initialCode?: string;
  lockCode?: boolean;
  isGameAlreadyRunning?: boolean;
  takenNicknames?: string[];
  onBack: () => void;
  onJoined: (code: string) => void;
}

export function MultiplayerJoinScreen({
  initialCode = '',
  lockCode = false,
  isGameAlreadyRunning = false,
  takenNicknames = [],
  onBack,
  onJoined,
}: MultiplayerJoinScreenProps) {
  const [code, setCode] = useState(() => normalizeRoomCode(initialCode));
  const [nickname, setNickname] = useState(() => generateRandomCzechNickname(takenNicknames));
  const [isJoining, setIsJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSubmit =
    code.length === ROOM_CODE_LENGTH && nickname.trim().length >= MIN_NICKNAME_LENGTH && !isJoining;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;

    setIsJoining(true);
    setError(null);
    try {
      const joined = await joinMultiplayerRoom(code, nickname);
      onJoined(joined.code);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nepodařilo se připojit do místnosti.');
    } finally {
      setIsJoining(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900/95 p-7 shadow-2xl space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="rounded-lg border border-slate-800 bg-slate-950 hover:bg-slate-800 p-2 text-slate-300 cursor-pointer"
            aria-label="Zpět"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
              Multiplayer
            </p>
            <h1 className="text-xl font-extrabold text-white">Připojit se ke hře</h1>
          </div>
        </div>

        {isGameAlreadyRunning && (
          <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 text-xs text-sky-200 flex items-start gap-2 leading-relaxed">
            <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
            <span>
              Hra v{'\u00A0'}místnosti <strong>{code}</strong> už probíhá – připojíš se rovnou do
              aktuálního kola (předchozí kola budou za 0{'\u00A0'}b.).
            </span>
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              4znakový kód místnosti
            </label>
            <input
              type="text"
              required
              readOnly={lockCode}
              maxLength={ROOM_CODE_LENGTH}
              value={code}
              onChange={(e) => setCode(normalizeRoomCode(e.target.value))}
              placeholder="A7K4"
              className={`w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-center font-mono text-2xl font-black tracking-[0.35em] uppercase text-white placeholder:text-slate-700 focus:border-sky-400 focus:outline-none ${
                lockCode ? 'opacity-80 cursor-not-allowed' : ''
              }`}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
                Tvá přezdívka (min. {MIN_NICKNAME_LENGTH} znaky)
              </label>
              <button
                type="button"
                onClick={() =>
                  setNickname(generateRandomCzechNickname([...takenNicknames, nickname]))
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-sky-400 hover:text-sky-300 cursor-pointer"
              >
                <Dices className="w-3.5 h-3.5" />
                Jiná přezdívka
              </button>
            </div>
            <input
              type="text"
              required
              minLength={MIN_NICKNAME_LENGTH}
              maxLength={MAX_NICKNAME_LENGTH}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              onFocus={(e) => e.currentTarget.select()}
              onMouseUp={(e) => {
                if (
                  e.currentTarget.selectionStart === 0 &&
                  e.currentTarget.selectionEnd === e.currentTarget.value.length
                ) {
                  e.preventDefault();
                }
              }}
              placeholder="Zadej svou přezdívku…"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-base font-semibold text-white placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
            />
            <p className="text-[11px] text-slate-500">
              Kliknutím se celá přezdívka označí k{'\u00A0'}okamžitému přepsání, nebo ji nech tak.
            </p>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={!canSubmit}
            className="w-full py-3.5 px-5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-45 text-slate-950 font-extrabold text-sm inline-flex items-center justify-center gap-2 shadow-lg shadow-sky-500/20 cursor-pointer"
          >
            {isJoining ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Připojuji se…
              </>
            ) : (
              <>
                <LogIn className="w-4 h-4 stroke-[2.5]" />
                Vstoupit do místnosti
              </>
            )}
          </button>
        </form>

        <p className="text-[11px] text-slate-500 text-center flex items-center justify-center gap-1.5">
          <Users className="w-3.5 h-3.5" />
          Kapacita místnosti je až 20 hráčů
        </p>
      </div>
    </div>
  );
}
