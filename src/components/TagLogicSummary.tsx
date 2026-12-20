import { Fragment } from 'react';
import type { LocationTag, TagFilterMode } from '../types/game';

interface TagLogicSummaryProps {
  selectedTags: LocationTag[];
  tagMode: TagFilterMode;
}

/**
 * Skládá srozumitelnou českou větu popisující aktuální logiku filtru tagů.
 * Každý tag zůstává v 1. pádu jako vizuální štítek, takže věta je vždy
 * gramaticky přirozená i pro jakýkoli nový tag přidaný v administraci.
 */
export function TagLogicSummary({ selectedTags, tagMode }: TagLogicSummaryProps) {
  if (selectedTags.length === 0) {
    return (
      <p className="rounded-lg border border-slate-800/80 bg-slate-900/60 px-3 py-1.5 text-[11px] text-slate-400 leading-relaxed">
        Bez omezení tagy – do výběru vstupují lokace se všemi štítky.
      </p>
    );
  }

  const badgeClass =
    tagMode === 'and'
      ? 'inline-block rounded px-1.5 py-0.5 mx-0.5 font-semibold bg-sky-500/15 text-sky-200 border border-sky-500/30'
      : 'inline-block rounded px-1.5 py-0.5 mx-0.5 font-semibold bg-emerald-500/15 text-emerald-200 border border-emerald-500/30';

  if (selectedTags.length === 1) {
    return (
      <p className="rounded-lg border border-slate-800/80 bg-slate-900/75 px-3 py-1.5 text-[11px] text-slate-300 leading-relaxed">
        Vybrány pouze lokace se štítkem{' '}
        <span className={badgeClass}>{selectedTags[0].label}</span>.
      </p>
    );
  }

  const connector = tagMode === 'and' ? ' a\u00A0zároveň ' : ' nebo ';

  return (
    <p className="rounded-lg border border-slate-800/80 bg-slate-900/75 px-3 py-1.5 text-[11px] text-slate-300 leading-relaxed">
      {tagMode === 'and'
        ? 'Vybrány pouze lokace, které mají zároveň všechny štítky: '
        : 'Vybrány lokace, které mají alespoň jeden ze štítků: '}
      {selectedTags.map((tag, index) => {
        const isLast = index === selectedTags.length - 1;
        const isSecondLast = index === selectedTags.length - 2;

        return (
          <Fragment key={tag.slug}>
            <span className={badgeClass}>{tag.label}</span>
            {!isLast && (
              <span className="text-slate-400 font-medium">
                {isSecondLast ? connector : ', '}
              </span>
            )}
          </Fragment>
        );
      })}
      .
    </p>
  );
}
