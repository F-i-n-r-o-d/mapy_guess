import { appVersionInfo } from '../config/version';

interface AppVersionBadgeProps {
  className?: string;
}

const ENV_LABELS = {
  production: 'produkce',
  preview: 'preview',
  local: 'local',
} as const;

/**
 * Kompaktní zobrazení aktuální sémantické verze aplikace a prostředí
 * (na produkci čistě `vX.Y.Z`, na preview/lokálu doplněno jemným štítkem prostředí).
 */
export function AppVersionBadge({ className = '' }: AppVersionBadgeProps) {
  const { version, buildEnv, branch, commitSha } = appVersionInfo;
  const tooltip = `Verze v${version} • prostředí: ${ENV_LABELS[buildEnv]} • větev: ${branch} • commit: ${commitSha}`;

  return (
    <span
      title={tooltip}
      className={`inline-flex items-center gap-1.5 font-mono text-[10px] leading-none text-slate-400 select-none ${className}`}
    >
      <span>v{version}</span>
      {buildEnv === 'preview' && (
        <span className="rounded px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wide bg-amber-500/15 text-amber-300 border border-amber-500/30">
          preview
        </span>
      )}
      {buildEnv === 'local' && (
        <span className="rounded px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wide bg-slate-800/90 text-slate-400 border border-slate-700/80">
          local
        </span>
      )}
    </span>
  );
}
