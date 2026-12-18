import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUUpLeft,
  CaretDown,
  CaretLeft,
  CaretRight,
  CircleNotch,
  ClockCounterClockwise,
  FileArrowUp,
  FilePdf,
  FilePpt,
  FolderOpen,
  Prohibit,
  Repeat,
  Shuffle,
  SkipBack,
  SkipForward,
} from '@phosphor-icons/react';
import Button from './ui/Button.jsx';
import Toggle from './ui/Toggle.jsx';
import NumberStepper from './ui/NumberStepper.jsx';

const PROGRESS_LABELS = {
  starting: 'Preparing…',
  'powerpoint-export': 'Exporting slides with PowerPoint…',
  'convert-to-pdf': 'Converting with LibreOffice…',
  rasterize: 'Rendering slide images…',
};

const AUTOPILOT = [
  { value: 'off', label: 'Manual', Icon: Prohibit },
  { value: 'forward', label: 'Forward', Icon: ArrowRight },
  { value: 'reverse', label: 'Reverse', Icon: ArrowLeft },
  { value: 'random', label: 'Random', Icon: Shuffle },
];

export const fileName = (p) => p.split(/[\\/]/).pop();
const isPdf = (p) => /\.pdf$/i.test(p);

function FileIcon({ path, size = 18, className = '' }) {
  const Icon = isPdf(path) ? FilePdf : FilePpt;
  return <Icon size={size} className={`shrink-0 text-primary-bright ${className}`} />;
}
const folderOf = (p) => p.split(/[\\/]/).slice(0, -1).join('\\');

// Which slide the next step lands on, given direction and loop. null means it
// cannot be known in advance (random); -1 means the deck ends here.
function upcomingIndex(deck) {
  if (deck.autopilot === 'random') return null;
  const n = deck.slideCount;
  const j = deck.currentIndex + (deck.autopilot === 'reverse' ? -1 : 1);
  if (j >= 0 && j < n) return j;
  return deck.loop ? (j + n) % n : -1;
}

export default function Perform(props) {
  const { deck, progress } = props;
  if (progress) return <Converting stage={progress} name={props.loadingName} />;
  if (!deck || props.showStart) return <EmptyState {...props} />;
  return <Loaded {...props} />;
}

function Converting({ stage, name }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
      <CircleNotch size={36} className="animate-spin text-primary-bright" />
      <div className="grid gap-1">
        <p className="font-heading text-[17px] font-semibold">
          {PROGRESS_LABELS[stage] ?? `Working… (${stage})`}
        </p>
        <p className="text-[13px] text-muted-foreground">
          {name ? `${name} · ` : ''}large decks can take a minute.
        </p>
      </div>
    </div>
  );
}

function EmptyState({ deck, sending, recent, onBrowse, onOpen, onResume, spoutStatus }) {
  const senderName = spoutStatus?.senderName ?? 'CUEVO PPT Loader';
  return (
    // m-auto rather than items-center: centred flex content that overflows
    // would be clipped at the top instead of scrolling.
    <div className="flex h-full overflow-y-auto py-4">
      <div className="m-auto grid w-full max-w-[560px] gap-6">
        {/* Back here with a deck still loaded: it keeps playing (and sending)
            until another file replaces it. */}
        {deck && (
          <div
            className="flex items-center gap-3 rounded-lg border border-border bg-card px-4 py-3"
          >
            <FileIcon path={deck.filePath} />
            <span className="grid min-w-0 flex-1">
              <span className="truncate text-[13px] font-medium">{fileName(deck.filePath)}</span>
              <span className="text-[11px] text-muted-foreground">
                Still loaded · slide {deck.currentIndex + 1} / {deck.slideCount}
                {sending ? ' · still live in Resolume' : ''}
              </span>
            </span>
            <Button size="sm" variant="secondary" onClick={onResume}>
              Back to deck <CaretRight size={13} weight="bold" />
            </Button>
          </div>
        )}

        <button
          type="button"
          onClick={onBrowse}
          className="group grid place-items-center gap-3 rounded-lg border-2 border-dashed
            border-border px-6 py-12 text-center transition-colors outline-none
            hover:border-primary-bright/60 hover:bg-primary/5
            focus-visible:border-primary-bright/60 focus-visible:ring-[3px] focus-visible:ring-ring/60"
        >
          <FileArrowUp
            size={40}
            className="text-muted-foreground transition-colors group-hover:text-primary-bright"
          />
          <span className="grid gap-1">
            <span className="font-heading text-[17px] font-semibold">
              Drop a presentation here
            </span>
            <span className="text-[13px] text-muted-foreground">
              or <span className="text-primary-bright underline underline-offset-2">browse</span>{' '}
              for a .pptx, .ppt or .pdf
            </span>
          </span>
        </button>

        {recent.length > 0 && (
          <div className="grid gap-2">
            <span className="flex items-center gap-1.5 text-[12px] font-medium text-muted-foreground">
              <ClockCounterClockwise size={13} /> Recent
            </span>
            <div className="grid overflow-hidden rounded-lg border border-border bg-card">
              {recent.filter((p) => p !== deck?.filePath).slice(0, 5).map((p) => (
                <RecentRow key={p} path={p} onClick={() => onOpen(p)} />
              ))}
            </div>
          </div>
        )}

        <ol className="grid grid-cols-3 gap-3 text-[12px] text-muted-foreground">
          {[
            ['Load', 'Drop or open a presentation.'],
            ['Go live', 'Press Go live at the top.'],
            ['Resolume', `Sources › Spout › “${senderName}”.`],
          ].map(([title, text], i) => (
            <li key={title} className="flex gap-2.5">
              <span
                className="grid size-5 shrink-0 place-items-center rounded-full bg-secondary
                  font-mono text-[11px] text-foreground"
              >
                {i + 1}
              </span>
              <span className="grid gap-0.5">
                <span className="font-medium text-foreground">{title}</span>
                {text}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function RecentRow({ path, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={path}
      className="flex items-center gap-3 border-b border-border px-4 py-2.5 text-left
        transition-colors last:border-b-0 hover:bg-accent"
    >
      <FileIcon path={path} />
      <span className="grid min-w-0">
        <span className="truncate text-[13px] font-medium">{fileName(path)}</span>
        <span className="truncate text-[11px] text-muted-foreground">{folderOf(path)}</span>
      </span>
    </button>
  );
}

function Loaded({
  deck,
  recent,
  sending,
  duration,
  onBrowse,
  onOpen,
  onBack,
  onNext,
  onPrev,
  onPlayAt,
  onAutopilot,
  onDuration,
  onLoop,
}) {
  const current = deck.slides[deck.currentIndex];
  const up = upcomingIndex(deck);
  const last = deck.slideCount - 1;

  return (
    <div className="flex h-full flex-col gap-3">
      {/* Toolbar: what is loaded. Going live is in the header. */}
      <div className="flex items-center gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={onBack}
            title="Back to the start screen. The deck stays loaded and keeps sending."
          >
            <ArrowUUpLeft size={15} /> Start
          </Button>
          <span className="h-6 w-px shrink-0 bg-border" />
          <FileIcon path={deck.filePath} size={20} />
          <div className="grid min-w-0">
            <span className="truncate text-[14px] font-semibold" title={deck.filePath}>
              {fileName(deck.filePath)}
            </span>
            <span className="text-[11px] text-muted-foreground">
              {deck.slideCount} {isPdf(deck.filePath) ? 'pages' : 'slides'}
            </span>
          </div>
          <OpenMenu recent={recent} current={deck.filePath} onBrowse={onBrowse} onOpen={onOpen} />
        </div>
      </div>

      <div className="flex min-h-0 flex-1 gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          {/* Program view. A red ring means this is exactly what Resolume shows. */}
          <div
            className={`relative flex min-h-0 flex-1 items-center justify-center overflow-hidden
              rounded-lg bg-black transition-shadow
              ${sending ? 'ring-2 ring-destructive/80' : 'ring-1 ring-border'}`}
          >
            {current && (
              <img
                draggable={false}
                src={current.url}
                alt={`Slide ${deck.currentIndex + 1}`}
                className="max-h-full max-w-full object-contain"
              />
            )}
            <span
              className={`absolute top-3 left-3 flex items-center gap-1.5 rounded-full px-2.5 py-1
                text-[11px] font-semibold tracking-wide backdrop-blur
                ${sending
                  ? 'bg-destructive/90 text-white'
                  : 'bg-black/70 text-muted-foreground'}`}
            >
              {sending ? (
                <>
                  <span className="size-1.5 animate-pulse rounded-full bg-white" /> LIVE
                </>
              ) : (
                'PREVIEW · not sent to Resolume'
              )}
            </span>
          </div>

          {/* Transport */}
          <div className="flex items-center justify-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              title="First slide (Home)"
              onClick={() => onPlayAt(0)}
              disabled={deck.currentIndex === 0}
            >
              <SkipBack size={16} weight="fill" />
            </Button>
            <Button variant="secondary" size="lg" onClick={onPrev} title="Previous (←)">
              <CaretLeft size={16} weight="bold" /> Prev
            </Button>
            <span className="min-w-[96px] text-center font-mono tabular-nums">
              <span className="text-[20px] font-semibold text-primary-bright">
                {deck.currentIndex + 1}
              </span>
              <span className="text-[14px] text-muted-foreground"> / {deck.slideCount}</span>
            </span>
            <Button size="lg" onClick={onNext} title="Next (→)">
              Next <CaretRight size={16} weight="bold" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              title="Last slide (End)"
              onClick={() => onPlayAt(last)}
              disabled={deck.currentIndex === last}
            >
              <SkipForward size={16} weight="fill" />
            </Button>
          </div>
        </div>

        {/* Scrolls only on the smallest windows; the scrollbar is hidden so it
            never eats into the controls' width. */}
        <aside className="flex w-[288px] shrink-0 flex-col gap-3 overflow-y-auto [scrollbar-width:none]">
          <Panel title="Autopilot">
            <div className="grid grid-cols-2 gap-1.5">
              {AUTOPILOT.map(({ value, label, Icon }) => {
                const active = deck.autopilot === value;
                const armed = active && value !== 'off';
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onAutopilot(value)}
                    className={`flex h-9 items-center justify-center gap-1.5 rounded-md border
                      text-[13px] font-medium transition-colors
                      ${armed
                        ? 'border-destructive/50 bg-destructive/15 text-destructive'
                        : active
                          ? 'border-border bg-secondary text-foreground'
                          : 'border-transparent text-muted-foreground hover:bg-accent hover:text-foreground'}`}
                  >
                    <Icon size={14} weight={active ? 'bold' : 'regular'} /> {label}
                  </button>
                );
              })}
            </div>
            <div className="mt-3 grid gap-3 border-t border-border pt-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[13px] whitespace-nowrap">Hold each slide</span>
                <NumberStepper
                  value={duration}
                  min={0.5}
                  max={600}
                  step={0.5}
                  unit="s"
                  onCommit={onDuration}
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-1.5 text-[13px]">
                  <Repeat size={14} className="text-muted-foreground" /> Loop at the end
                </span>
                <Toggle checked={deck.loop} onChange={onLoop} />
              </div>
            </div>
          </Panel>

          <Panel title="Up next">
            <div
              className="relative flex aspect-video items-center justify-center overflow-hidden
                rounded-md bg-black ring-1 ring-border"
            >
              {up === null ? (
                <span className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
                  <Shuffle size={14} /> Random slide
                </span>
              ) : up === -1 ? (
                <span className="text-[12px] text-muted-foreground">End of deck</span>
              ) : (
                <>
                  <img
                draggable={false}
                    src={deck.slides[up].url}
                    alt={`Slide ${up + 1}`}
                    className="max-h-full max-w-full object-contain"
                  />
                  <span
                    className="absolute right-2 bottom-2 rounded bg-black/75 px-1.5 py-0.5
                      font-mono text-[11px]"
                  >
                    {up + 1}
                  </span>
                </>
              )}
            </div>
          </Panel>

          <div className="mt-auto grid gap-1.5 px-1 text-[11px] text-muted-foreground">
            <Shortcut keys={['←', '→']} label="Previous / next" />
            <Shortcut keys={['PgUp', 'PgDn']} label="Presentation clicker" />
            <Shortcut keys={['Home', 'End']} label="First / last slide" />
          </div>
        </aside>
      </div>

      <Filmstrip deck={deck} upcoming={up} onPlayAt={onPlayAt} />
    </div>
  );
}

function Panel({ title, children }) {
  return (
    <section className="rounded-lg border border-border bg-card p-3">
      <h2 className="mb-2.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
        {title}
      </h2>
      {children}
    </section>
  );
}

export function Shortcut({ keys, label }) {
  return (
    <span className="flex items-center justify-between gap-3">
      <span>{label}</span>
      <span className="flex gap-1">
        {keys.map((k) => (
          <kbd
            key={k}
            className="min-w-[22px] rounded border border-border bg-secondary px-1.5 py-0.5
              text-center font-mono text-[10px] text-foreground"
          >
            {k}
          </kbd>
        ))}
      </span>
    </span>
  );
}

function Filmstrip({ deck, upcoming, onPlayAt }) {
  const activeRef = useRef(null);

  // Keep the live slide in view as autopilot or the keyboard moves through it.
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [deck.currentIndex]);

  return (
    <div className="-mx-1 flex shrink-0 gap-2 overflow-x-auto px-1 pt-1 pb-2">
      {deck.slides.map((s, i) => {
        const active = i === deck.currentIndex;
        return (
          <button
            key={s.pngPath}
            ref={active ? activeRef : null}
            type="button"
            onClick={() => onPlayAt(i)}
            title={`Go to slide ${i + 1}`}
            className={`relative aspect-video w-[120px] shrink-0 overflow-hidden rounded-md bg-black
              transition-all outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60
              ${active
                ? 'ring-2 ring-primary-bright'
                : i === upcoming
                  ? 'opacity-90 ring-1 ring-primary-bright/40'
                  : 'opacity-60 ring-1 ring-border hover:opacity-100'}`}
          >
            <img
                draggable={false}
              src={s.url}
              alt=""
              loading="lazy"
              decoding="async"
              className="size-full object-contain"
            />
            <span
              className={`absolute bottom-1 left-1 rounded px-1 font-mono text-[10px]
                ${active ? 'bg-primary text-white' : 'bg-black/75 text-foreground'}`}
            >
              {i + 1}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function OpenMenu({ recent, current, onBrowse, onOpen }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (e.type === 'keydown' ? e.key === 'Escape' : !ref.current?.contains(e.target)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', close);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', close);
    };
  }, [open]);

  const others = recent.filter((p) => p !== current).slice(0, 6);
  const pick = (fn) => () => {
    setOpen(false);
    fn();
  };

  return (
    <div ref={ref} className="relative">
      <Button variant="outline" size="sm" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <FolderOpen size={15} /> Open <CaretDown size={12} />
      </Button>
      {open && (
        <div
          className="absolute top-full left-0 z-20 mt-1.5 grid w-[320px] overflow-hidden rounded-lg
            border border-border bg-popover py-1 shadow-xl"
        >
          <button
            type="button"
            onClick={pick(onBrowse)}
            className="flex items-center gap-2.5 px-3 py-2 text-left text-[13px] hover:bg-accent"
          >
            <FileArrowUp size={16} className="text-muted-foreground" /> Browse files…
          </button>
          {others.length > 0 && (
            <>
              <span className="mt-1 border-t border-border px-3 pt-2 pb-1 text-[11px] text-muted-foreground">
                Recent
              </span>
              {others.map((p) => (
                <button
                  key={p}
                  type="button"
                  title={p}
                  onClick={pick(() => onOpen(p))}
                  className="flex items-center gap-2.5 px-3 py-1.5 text-left text-[13px] hover:bg-accent"
                >
                  <FileIcon path={p} size={16} />
                  <span className="truncate">{fileName(p)}</span>
                </button>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}
