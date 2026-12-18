import { useEffect, useState } from 'react';
import { Minus, Plus } from '@phosphor-icons/react';

// Typing is kept as a local draft and only committed on Enter or blur: a plain
// number input would fire on every keystroke, so clearing the field to type
// "10" briefly sends 0 to the engine.
export default function NumberStepper({
  value,
  onCommit,
  min = 0,
  max = Infinity,
  step = 1,
  unit = '',
  disabled = false,
  id,
  className = '',
}) {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => setDraft(String(value)), [value]);

  const commit = (raw) => {
    const n = Number(raw);
    if (raw === '' || !Number.isFinite(n)) {
      setDraft(String(value));
      return;
    }
    const clamped = Math.min(max, Math.max(min, Math.round(n / step) * step || min));
    // Trim float noise from steps like 0.5 without losing them.
    const tidy = Number(clamped.toFixed(3));
    setDraft(String(tidy));
    if (tidy !== value) onCommit(tidy);
  };

  const btn =
    'grid size-9 shrink-0 place-items-center text-muted-foreground transition-colors ' +
    'hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-40';

  return (
    <div
      className={`inline-flex h-9 items-stretch overflow-hidden rounded-md border border-input
        ${disabled ? 'opacity-45' : ''} ${className}`}
    >
      <button
        type="button"
        aria-label="Decrease"
        className={btn}
        disabled={disabled || value <= min}
        onClick={() => commit(String(value - step))}
      >
        <Minus size={13} weight="bold" />
      </button>
      <label className="flex items-center gap-1 border-x border-input px-2.5">
        <input
          id={id}
          inputMode="decimal"
          disabled={disabled}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={(e) => commit(e.target.value.trim())}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') {
              setDraft(String(value));
              e.currentTarget.blur();
            }
          }}
          className="w-12 bg-transparent text-right font-mono text-[13px] tabular-nums outline-none"
        />
        {unit && <span className="text-[12px] text-muted-foreground">{unit}</span>}
      </label>
      <button
        type="button"
        aria-label="Increase"
        className={btn}
        disabled={disabled || value >= max}
        onClick={() => commit(String(value + step))}
      >
        <Plus size={13} weight="bold" />
      </button>
    </div>
  );
}
