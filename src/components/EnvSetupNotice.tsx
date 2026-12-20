import { AlertTriangle, ExternalLink, KeyRound, Terminal } from 'lucide-react';
import type { EnvVarRequirement } from '../config/env';

interface EnvSetupNoticeProps {
  missingVars: EnvVarRequirement[];
}

export function EnvSetupNotice({ missingVars }: EnvSetupNoticeProps) {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-800 bg-slate-900/90 shadow-2xl overflow-hidden">
        {/* Hlavička */}
        <div className="border-b border-slate-800 bg-gradient-to-r from-amber-500/15 via-slate-900 to-slate-900 px-6 py-5 flex items-start gap-4">
          <div className="rounded-xl bg-amber-500/15 border border-amber-500/30 p-3 text-amber-400 shrink-0">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
              MapyGuess CZ – Chybí konfigurace
            </p>
            <h1 className="text-xl sm:text-2xl font-bold text-white mt-1">
              Doplň API klíče v{'\u00A0'}souboru <code className="text-emerald-400 font-mono">.env.local</code>
            </h1>
            <p className="text-sm text-slate-400 mt-1.5 leading-relaxed">
              Aplikace vyžaduje API klíče pro Google Street View a{'\u00A0'}mapové podklady Mapy.com. Níže najdeš
              přesný přehled proměnných, které aktuálně chybí.
            </p>
          </div>
        </div>

        {/* Seznam chybějících proměnných */}
        <div className="p-6 space-y-4">
          <div className="space-y-3">
            {missingVars.map((item) => (
              <div
                key={item.key}
                className="rounded-xl border border-rose-500/30 bg-rose-950/20 p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <KeyRound className="w-4 h-4 text-rose-400 shrink-0" />
                    <code className="font-mono text-sm font-bold text-rose-300">{item.key}</code>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 font-medium">
                      Chybí
                    </span>
                  </div>
                  <p className="text-sm font-medium text-slate-200">{item.label}</p>
                  <p className="text-xs text-slate-400 leading-relaxed">{item.description}</p>
                </div>

                <a
                  href={item.docsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 hover:text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/25 px-3 py-2 rounded-lg transition-colors shrink-0 self-start"
                >
                  Získat klíč
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            ))}
          </div>

          {/* Rychlý návod */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <Terminal className="w-4 h-4 text-emerald-400" />
              Jak pokračovat
            </div>
            <ol className="text-sm text-slate-300 space-y-1.5 list-decimal list-inside">
              <li>
                Zkopíruj šablonu <code className="font-mono text-emerald-400">.env.example</code> do
                nového souboru <code className="font-mono text-emerald-400">.env.local</code> v{'\u00A0'}kořeni
                projektu.
              </li>
              <li>Doplň své API klíče za rovnítka bez uvozovek.</li>
              <li>
                Restartuj vývojový server (<code className="font-mono text-slate-200">pnpm dev</code>),
                aby Vite načetl nové proměnné.
              </li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}
