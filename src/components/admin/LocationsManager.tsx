import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  Pencil,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import { deleteLocationAdmin, updateLocationStatusAdmin } from '../../services/adminRepository';
import type { GameLocation, LocationStatus } from '../../types/game';

interface LocationsManagerProps {
  locations: GameLocation[];
  onEditLocation: (location: GameLocation) => void;
  onStatusChanged: (id: string, status: LocationStatus) => void;
  onDeleted: (id: string) => void;
}

const ENV_LABELS = {
  city: 'Město',
  village: 'Vesnice',
  mountains: 'Hory',
  countryside: 'Venkov',
} as const;

const DIFFICULTY_LABELS = {
  easy: 'Lehká',
  medium: 'Střední',
  hard: 'Těžká',
} as const;

export function LocationsManager({
  locations,
  onEditLocation,
  onStatusChanged,
  onDeleted,
}: LocationsManagerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<LocationStatus | 'all'>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const counts = useMemo(() => {
    return {
      all: locations.length,
      approved: locations.filter((l) => l.status === 'approved').length,
      pending: locations.filter((l) => l.status === 'pending').length,
      rejected: locations.filter((l) => l.status === 'rejected').length,
    };
  }, [locations]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return locations.filter((loc) => {
      if (statusFilter !== 'all' && loc.status !== statusFilter) return false;
      if (!q) return true;
      return (
        loc.name.toLowerCase().includes(q) ||
        loc.regionName.toLowerCase().includes(q) ||
        (loc.districtName ?? '').toLowerCase().includes(q) ||
        loc.tags.some((t) => t.includes(q))
      );
    });
  }, [locations, searchQuery, statusFilter]);

  const handleToggleStatus = async (loc: GameLocation) => {
    const nextStatus: LocationStatus = loc.status === 'approved' ? 'pending' : 'approved';
    setBusyId(loc.id);
    try {
      await updateLocationStatusAdmin(loc.id, nextStatus);
      onStatusChanged(loc.id, nextStatus);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    try {
      await deleteLocationAdmin(id);
      onDeleted(id);
      setConfirmDeleteId(null);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Vyhledávání + filtry stavu */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Hledat podle názvu, kraje, okresu nebo tagu…"
            className="w-full rounded-xl border border-slate-800 bg-slate-900 pl-9 pr-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {(
            [
              { key: 'all', label: `Vše (${counts.all})` },
              { key: 'approved', label: `Schválené (${counts.approved})` },
              { key: 'pending', label: `Návrhy (${counts.pending})` },
              { key: 'rejected', label: `Zamítnuté (${counts.rejected})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                statusFilter === tab.key
                  ? 'border-emerald-400 bg-emerald-500/15 text-emerald-200'
                  : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Seznam lokací */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 overflow-hidden divide-y divide-slate-800/80">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            Žádné lokace neodpovídají filtru.
          </div>
        ) : (
          filtered.map((loc) => (
            <div
              key={loc.id}
              className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-slate-800/30 transition-colors"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold border ${
                      loc.status === 'approved'
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        : loc.status === 'pending'
                          ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                          : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                    }`}
                  >
                    {loc.status === 'approved' ? (
                      <CheckCircle2 className="w-3 h-3" />
                    ) : loc.status === 'pending' ? (
                      <Clock className="w-3 h-3" />
                    ) : (
                      <XCircle className="w-3 h-3" />
                    )}
                    {loc.status === 'approved'
                      ? 'Schváleno'
                      : loc.status === 'pending'
                        ? 'Návrh'
                        : 'Zamítnuto'}
                  </span>

                  <h3 className="text-sm font-bold text-white truncate">{loc.name}</h3>

                  {loc.pano && (
                    <span
                      title={`Pano ID: ${loc.pano}`}
                      className="inline-flex items-center gap-1 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-mono text-emerald-300"
                    >
                      <Lock className="w-2.5 h-2.5" />
                      pano
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-wrap text-xs text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-slate-500" />
                    {loc.regionName}
                    {loc.districtName ? ` • okres ${loc.districtName}` : ''}
                  </span>
                  <span className="text-slate-600">|</span>
                  <span>{ENV_LABELS[loc.environment]}</span>
                  <span className="text-slate-600">|</span>
                  <span>{DIFFICULTY_LABELS[loc.difficulty]}</span>
                  <span className="text-slate-600">|</span>
                  <span>{loc.isInhabited ? 'Obydlené' : 'Odlehlé'}</span>
                </div>

                {loc.tags.length > 0 && (
                  <div className="flex items-center gap-1 flex-wrap pt-0.5">
                    {loc.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded bg-slate-950 border border-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-400"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Akce */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={busyId === loc.id}
                  onClick={() => onEditLocation(loc)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Upravit
                </button>

                <button
                  type="button"
                  disabled={busyId === loc.id}
                  onClick={() => handleToggleStatus(loc)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 hover:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-300 cursor-pointer"
                >
                  {loc.status === 'approved' ? 'Skrýt do návrhů' : 'Schválit'}
                </button>

                {confirmDeleteId === loc.id ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={busyId === loc.id}
                      onClick={() => handleDelete(loc.id)}
                      className="rounded-lg bg-rose-600 hover:bg-rose-500 px-2.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                    >
                      Potvrdit
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="rounded-lg bg-slate-800 px-2 py-1.5 text-xs text-slate-300 cursor-pointer"
                    >
                      Ne
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={busyId === loc.id}
                    onClick={() => setConfirmDeleteId(loc.id)}
                    title="Smazat lokaci"
                    className="rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 p-1.5 text-rose-300 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
