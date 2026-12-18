import { useState, useCallback, useEffect, useRef } from 'react';
import {
  FileArrowUp,
  GearSix,
  Heart,
  Presentation,
  Warning,
  X,
} from '@phosphor-icons/react';
import Badge from './components/ui/Badge.jsx';
import OutputControl from './components/OutputControl.jsx';
import Perform, { fileName } from './components/Perform.jsx';
import Setup from './components/Setup.jsx';
import Donate from './components/Donate.jsx';
import appIcon from '../../icon/app-icon.png';

const TABS = [
  { id: 'perform', label: 'Perform', Icon: Presentation },
  { id: 'setup', label: 'Setup', Icon: GearSix },
  { id: 'donate', label: 'Donate', Icon: Heart },
];

const NEXT_KEYS = new Set(['ArrowRight', 'ArrowDown', 'PageDown']);
const PREV_KEYS = new Set(['ArrowLeft', 'ArrowUp', 'PageUp']);

// ipcRenderer.invoke wraps main-process errors in its own prefix, which means
// nothing to the operator.
const cleanError = (err) =>
  String(err?.message || err).replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/, '');

const isPresentation = (name) => /\.(pptx?|pdf)$/i.test(name);

export default function App() {
  const [tab, setTab] = useState('perform');
  const [deck, setDeck] = useState(null);
  const [progress, setProgress] = useState(null);
  const [loadingName, setLoadingName] = useState(null);
  const [error, setError] = useState(null);
  const [spoutStatus, setSpoutStatus] = useState(null);
  const [scaleMode, setScaleMode] = useState('fit');
  const [fade, setFade] = useState(true);
  const [fadeDurationMs, setFadeDurationMs] = useState(400);
  // Duration and loop live in the engine even with no deck loaded, so they are
  // mirrored here rather than read off the deck.
  const [duration, setDuration] = useState(5);
  const [loop, setLoop] = useState(true);
  const [senderName, setSenderName] = useState('CUEVO PPT Loader');
  const [engines, setEngines] = useState(null);
  const [recent, setRecent] = useState([]);
  const [dragging, setDragging] = useState(false);
  // Start screen over a loaded deck. View-only: the deck keeps playing.
  const [showStart, setShowStart] = useState(false);
  const dragDepth = useRef(0);

  const refreshRecent = useCallback(async () => {
    setRecent((await window.api.fileGetRecent()).slice().reverse());
  }, []);

  useEffect(() => {
    const offProgress = window.api.onConvertProgress((p) => setProgress(p.stage));
    const offComplete = window.api.onConvertComplete((d) => {
      setProgress(null);
      setShowStart(false);
      setDeck(d);
    });
    const offDeckUpdate = window.api.onDeckUpdate((d) => setDeck(d));
    window.api.spoutStatus().then(setSpoutStatus);
    window.api.engineList().then(setEngines);
    refreshRecent();
    window.api.settingsLoad().then((s) => {
      setScaleMode(s.scaleMode);
      setFade(s.fade);
      setFadeDurationMs(s.fadeDurationMs);
      setDuration(s.duration);
      setLoop(s.loop);
      if (s.spoutSenderName) setSenderName(s.spoutSenderName);
    });
    return () => {
      offProgress();
      offComplete();
      offDeckUpdate();
    };
  }, [refreshRecent]);

  useEffect(() => {
    if (!deck) return;
    setDuration(deck.duration);
    setLoop(deck.loop);
  }, [deck?.duration, deck?.loop]);

  const runLoad = useCallback(
    async (load, name) => {
      setError(null);
      setLoadingName(name ?? null);
      setTab('perform');
      try {
        const result = await load();
        if (result) {
          setDeck(result);
          setShowStart(false);
        }
        await refreshRecent();
      } catch (err) {
        setProgress(null);
        setError(cleanError(err));
      } finally {
        setLoadingName(null);
      }
    },
    [refreshRecent],
  );

  const handleBrowse = useCallback(() => runLoad(() => window.api.fileLoad()), [runLoad]);
  const handleOpen = useCallback(
    (filePath) => runLoad(() => window.api.fileOpen(filePath), fileName(filePath)),
    [runLoad],
  );

  const handleToggleOutput = useCallback(async () => {
    setError(null);
    try {
      setSpoutStatus(
        spoutStatus?.running ? await window.api.spoutStop() : await window.api.spoutStart(),
      );
    } catch (err) {
      setError(cleanError(err));
    }
  }, [spoutStatus]);

  const handleNext = useCallback(async () => {
    const d = await window.api.playbackNext();
    if (d) setDeck(d);
  }, []);

  const handlePrev = useCallback(async () => {
    const d = await window.api.playbackPrev();
    if (d) setDeck(d);
  }, []);

  const handlePlayAt = useCallback(async (index) => {
    const d = await window.api.playbackPlayAt(index);
    if (d) setDeck(d);
  }, []);

  const handleScale = useCallback(async (mode) => {
    setScaleMode(mode);
    await window.api.scaleSet(mode);
  }, []);

  const handleAutopilot = useCallback(async (mode) => {
    const d = await window.api.autopilotSet(mode);
    if (d) setDeck(d);
  }, []);

  const handleDuration = useCallback(async (seconds) => {
    setDuration(seconds);
    const d = await window.api.durationSet(seconds);
    if (d) setDeck(d);
  }, []);

  const handleLoop = useCallback(async (enabled) => {
    setLoop(enabled);
    const d = await window.api.loopSet(enabled);
    if (d) setDeck(d);
  }, []);

  const handleFade = useCallback(async (enabled, ms) => {
    const result = await window.api.fadeSet(enabled, ms);
    setFade(result.fade);
    setFadeDurationMs(result.fadeDurationMs);
  }, []);

  // Switching re-renders the open deck; progress arrives through the same
  // convert events as a load, and Setup shows it inline so the tab stays put.
  const handleEngine = useCallback(async (name) => {
    setError(null);
    setEngines((prev) => ({ ...prev, current: name }));
    try {
      await window.api.engineSet(name);
    } catch (err) {
      setProgress(null);
      setError(cleanError(err));
    }
  }, []);

  // Keyboard and presentation clickers (which send PageUp/PageDown).
  useEffect(() => {
    if (tab !== 'perform' || !deck || progress || showStart) return undefined;
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (e.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      if (NEXT_KEYS.has(e.key)) handleNext();
      else if (PREV_KEYS.has(e.key)) handlePrev();
      else if (e.key === 'Home') handlePlayAt(0);
      else if (e.key === 'End') handlePlayAt(deck.slideCount - 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tab, deck, progress, showStart, handleNext, handlePrev, handlePlayAt]);

  // Drag-and-drop anywhere in the window. Without preventDefault, Chromium
  // navigates the whole window to a dropped file.
  const onDragEnter = (e) => {
    e.preventDefault();
    if (!e.dataTransfer.types.includes('Files')) return;
    dragDepth.current += 1;
    setDragging(true);
  };
  const onDragLeave = () => {
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDragging(false);
  };
  const onDrop = (e) => {
    e.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (!isPresentation(file.name)) {
      setError(`“${file.name}” can’t be loaded. Drop a .pptx, .ppt or .pdf.`);
      return;
    }
    handleOpen(window.api.pathForFile(file));
  };

  const sending = Boolean(spoutStatus?.running);
  const autopilotOn = deck && deck.autopilot !== 'off';

  return (
    <div
      className="relative flex h-full flex-col"
      onDragEnter={onDragEnter}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      {/* Doubles as the window title bar: 48px to match titleBarOverlay.height
          in src/main/index.js. */}
      <header className="drag-region flex h-12 shrink-0 items-center border-b border-border">
        <div className="titlebar-inner flex h-full items-center justify-between pr-4 pl-4">
          <div className="flex items-center gap-5">
            <div className="flex items-center gap-2.5">
              <img src={appIcon} alt="" className="size-[22px] rounded-[5px]" />
              <span className="font-heading text-[14px] tracking-tight">
                <span className="text-muted-foreground">CUEVO</span>{' '}
                <span className="font-semibold">PPT Loader</span>
              </span>
            </div>

            <nav className="no-drag flex gap-1 rounded-md bg-secondary p-1">
              {TABS.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  onClick={() => setTab(id)}
                  className={`flex items-center gap-1.5 rounded-sm px-3 py-1 text-[13px] font-medium
                    transition-colors
                    ${tab === id
                      ? 'bg-card text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'}`}
                >
                  <Icon size={14} weight={tab === id ? 'bold' : 'regular'} />
                  {label}
                </button>
              ))}
            </nav>

            <div className="no-drag">
              <OutputControl status={spoutStatus} sending={sending} onToggle={handleToggleOutput} />
            </div>
          </div>

          {/* Status never hides behind a tab: it is what you glance at mid-set. */}
          <div className="flex items-center gap-3.5 text-[12px]">
            <Badge
              tone={autopilotOn ? 'live' : 'muted'}
              className={autopilotOn ? 'autopilot-breathe' : ''}
            >
              {autopilotOn ? `AUTO ${deck.autopilot.toUpperCase()}` : 'Manual'}
            </Badge>

            <span
              className={`font-mono tabular-nums ${deck ? 'text-primary-bright' : 'text-muted-foreground'}`}
            >
              {deck ? `${deck.currentIndex + 1} / ${deck.slideCount}` : '-- / --'}
            </span>
          </div>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="flex shrink-0 items-center gap-2 border-b border-destructive/40 bg-destructive/15
            px-5 py-2 text-[13px] text-destructive"
        >
          <Warning size={15} weight="fill" className="shrink-0" />
          <span className="min-w-0 flex-1">{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="rounded p-1 hover:bg-destructive/20"
            aria-label="Dismiss"
          >
            <X size={14} />
          </button>
        </div>
      )}

      <main
        className={`min-h-0 flex-1 px-5 py-4 ${tab === 'perform' ? 'overflow-hidden' : 'overflow-y-auto py-6'}`}
      >
        {tab === 'perform' && (
          <Perform
            deck={deck}
            progress={progress}
            loadingName={loadingName}
            recent={recent}
            sending={sending}
            spoutStatus={spoutStatus}
            duration={duration}
            onBrowse={handleBrowse}
            onOpen={handleOpen}
            showStart={showStart}
            onBack={() => setShowStart(true)}
            onResume={() => setShowStart(false)}
            onNext={handleNext}
            onPrev={handlePrev}
            onPlayAt={handlePlayAt}
            onAutopilot={handleAutopilot}
            onDuration={handleDuration}
            onLoop={handleLoop}
          />
        )}
        {tab === 'setup' && (
          <Setup
            spoutStatus={spoutStatus}
            sending={sending}
            senderName={spoutStatus?.senderName ?? senderName}
            scaleMode={scaleMode}
            fade={fade}
            fadeDurationMs={fadeDurationMs}
            duration={duration}
            loop={loop}
            engines={engines}
            progress={progress}
            onScale={handleScale}
            onFade={handleFade}
            onDuration={handleDuration}
            onLoop={handleLoop}
            onEngine={handleEngine}
          />
        )}
        {tab === 'donate' && <Donate />}
      </main>

      {dragging && (
        <div
          className="pointer-events-none absolute inset-0 z-50 grid place-items-center
            bg-background/85 backdrop-blur-sm"
        >
          <div
            className="grid place-items-center gap-3 rounded-xl border-2 border-dashed
              border-primary-bright px-16 py-12 text-center"
          >
            <FileArrowUp size={40} className="text-primary-bright" />
            <p className="font-heading text-[17px] font-semibold">Drop to load presentation</p>
            <p className="text-[13px] text-muted-foreground">.pptx, .ppt or .pdf</p>
          </div>
        </div>
      )}
    </div>
  );
}
