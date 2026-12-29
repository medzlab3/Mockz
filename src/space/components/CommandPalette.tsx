import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { normalizeSearch } from '../furnitureSearch';
import {
  highlightParts,
  orderCommandsWithRecents,
  pushRecentCommand,
  readRecentCommands,
  resultCountLabel
} from '../palette';

export interface Command {
  id: string;
  group: string;
  label: string;
  hint?: string;
  keywords?: string;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  commands: Command[];
  onClose: () => void;
}

/** Palette de commandes (⌘/Ctrl + K) : recherche, flèches, Entrée, Échap. */
export const CommandPalette: React.FC<CommandPaletteProps> = ({ open, commands, onClose }) => {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [recents, setRecents] = useState<string[]>(() => readRecentCommands());
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActive(0);
    const t = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(t);
  }, [open]);

  const filtered = useMemo(() => {
    const tokens = normalizeSearch(query).split(' ').filter(Boolean);
    if (tokens.length === 0) return orderCommandsWithRecents(commands, recents);
    return commands.filter((c) => {
      const hay = normalizeSearch([c.label, c.group, c.hint ?? '', c.keywords ?? ''].join(' '));
      return tokens.every(
        (t) =>
          hay.includes(t) ||
          (t.length > 3 && t.endsWith('s') && hay.includes(t.slice(0, -1)))
      );
    });
  }, [commands, query, recents]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const el = listRef.current?.querySelector('[data-active="true"]') as HTMLElement | null;
    el?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  if (!open) return null;

  const runIndex = (index: number, keepOpen = false) => {
    const cmd = filtered[index];
    if (!cmd) return;
    setRecents(pushRecentCommand(cmd.id));
    if (keepOpen) {
      setQuery('');
      setActive(0);
      inputRef.current?.focus();
      window.setTimeout(() => cmd.run(), 0);
      return;
    }
    onClose();
    // Laisse la palette se refermer avant d'exécuter (utile si l'action ouvre une autre modale).
    window.setTimeout(() => cmd.run(), 0);
  };

  const onInputKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => Math.min(Math.max(0, filtered.length - 1), i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      runIndex(active, e.shiftKey);
    }
  };

  let lastGroup = '';

  return (
    <div
      className="mz-modal-backdrop mz-palette-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="mz-modal-card mz-palette-card"
        role="dialog"
        aria-modal="true"
        aria-label="Palette de commandes"
      >
        <div className="mz-palette-head">
          <Search aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="mz-palette-list"
            aria-autocomplete="list"
            aria-label="Rechercher une commande"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onInputKey}
            placeholder="Tapez une commande : étape, vue, ajouter plante…"
            className="mz-palette-input"
          />
          <span className="ml-auto mr-2 shrink-0 text-[10px] font-semibold text-dark-400">
            {resultCountLabel(filtered.length)}
          </span>
          <kbd className="mz-palette-kbd">Échap</kbd>
        </div>
        <div
          id="mz-palette-list"
          ref={listRef}
          role="listbox"
          aria-label="Commandes"
          className="mz-palette-list custom-scrollbar"
        >
          {filtered.length === 0 ? (
            <p className="mz-palette-empty">Aucune commande pour « {query.trim()} ».</p>
          ) : (
            filtered.map((c, i) => {
              const header = c.group !== lastGroup ? c.group : null;
              lastGroup = c.group;
              return (
                <React.Fragment key={c.id}>
                  {header && <p className="mz-palette-group">{header}</p>}
                  <button
                    type="button"
                    role="option"
                    aria-selected={i === active}
                    data-active={i === active ? 'true' : 'false'}
                    onMouseMove={() => setActive(i)}
                    onClick={() => runIndex(i)}
                    className="mz-palette-item"
                  >
                    <span className="min-w-0 flex-1 truncate">
                      {highlightParts(c.label, query).map((part, idx) =>
                        part.hit ? (
                          <mark key={idx} className="bg-transparent font-bold text-gold-400">
                            {part.text}
                          </mark>
                        ) : (
                          <React.Fragment key={idx}>{part.text}</React.Fragment>
                        )
                      )}
                    </span>
                    {c.hint && <span className="mz-palette-item-hint">{c.hint}</span>}
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
