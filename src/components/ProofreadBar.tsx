import React, { useMemo } from 'react';
import { SpellCheck, Sparkles } from 'lucide-react';
import {
  TEXT_SNIPPETS,
  applySpellIssue,
  autocorrect,
  proofread
} from '../print/spellcheck';

interface ProofreadBarProps {
  text: string;
  context: 'comment' | 'batNotes';
  onApply: (next: string) => void;
  /** Masque les phrases types (garde seulement les corrections). */
  hideSnippets?: boolean;
}

/**
 * Correcteur orthographique et suggestions de phrases pour les champs texte
 * du studio Print : signale les fautes courantes, les répétitions, les
 * espaces et la ponctuation, et propose une correction en un clic.
 */
export const ProofreadBar: React.FC<ProofreadBarProps> = ({
  text,
  context,
  onApply,
  hideSnippets = false
}) => {
  const issues = useMemo(() => proofread(text), [text]);
  const snippets = TEXT_SNIPPETS[context] || [];
  const hasIssues = issues.length > 0;
  if (!hasIssues && (hideSnippets || snippets.length === 0)) return null;

  const insertSnippet = (snippet: string) => {
    const base = text.trimEnd();
    onApply(base ? `${base}${/[.!?]$/.test(base) ? ' ' : ' '}${snippet}` : snippet);
  };

  return (
    <div className="space-y-1.5">
      {hasIssues && (
        <div className="rounded-xl border border-amber-400/30 bg-amber-400/[0.06] p-2 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
              <SpellCheck className="h-3.5 w-3.5" aria-hidden="true" />
              {issues.length} point{issues.length > 1 ? 's' : ''} à vérifier
            </span>
            <button
              type="button"
              onClick={() => onApply(autocorrect(text))}
              className="rounded-lg border border-amber-400/40 bg-amber-400/10 px-2 py-1 text-[10px] font-bold text-amber-200 transition-colors hover:bg-amber-400/20"
            >
              Tout corriger
            </button>
          </div>
          <ul className="space-y-1">
            {issues.slice(0, 4).map((issue, idx) => (
              <li key={`${issue.start}-${issue.type}-${idx}`} className="flex items-center justify-between gap-2">
                <span className="min-w-0 flex-1 text-[10px] leading-snug text-dark-200">
                  {issue.message}
                </span>
                {issue.replacement !== undefined && (
                  <button
                    type="button"
                    onClick={() => onApply(applySpellIssue(text, issue))}
                    className="flex-shrink-0 rounded-lg border border-dark-700/80 bg-dark-850 px-2 py-0.5 text-[10px] font-semibold text-gold-400 transition-colors hover:border-gold-400/50"
                  >
                    {issue.fixLabel || 'Corriger'}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {!hideSnippets && snippets.length > 0 && (
        <div>
          <span className="flex items-center gap-1 text-[10px] font-semibold text-dark-400">
            <Sparkles className="h-3 w-3 text-gold-400" aria-hidden="true" />
            Phrases types
          </span>
          <div className="mt-1 flex flex-wrap gap-1">
            {snippets.map((snippet) => (
              <button
                key={snippet}
                type="button"
                title={snippet}
                onClick={() => insertSnippet(snippet)}
                className="max-w-full truncate rounded-lg border border-dark-700/70 bg-dark-850 px-2 py-1 text-[10px] text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-300"
              >
                + {snippet.length > 44 ? `${snippet.slice(0, 43)}…` : snippet}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default ProofreadBar;
