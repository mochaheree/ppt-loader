import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from '@phosphor-icons/react';
import Button from './ui/Button.jsx';
import Segmented from './ui/Segmented.jsx';
import Toggle from './ui/Toggle.jsx';
import NumberStepper from './ui/NumberStepper.jsx';
import { Shortcut } from './Perform.jsx';

const SCALE_MODES = [
  { value: 'native', label: 'Native', hint: 'Pixel for pixel. Larger slides crop, smaller ones letterbox.' },
  { value: 'fit', label: 'Fit', hint: 'The whole slide stays visible, letterboxed if the ratio differs.' },
  { value: 'fill', label: 'Fill', hint: 'Covers the whole frame and crops whatever overflows.' },
  { value: 'stretch', label: 'Stretch', hint: 'Covers the whole frame and distorts the ratio to do it.' },
];

export default function Setup({
  spoutStatus,
  sending,
  senderName,
  scaleMode,
  fade,
  fadeDurationMs,
  duration,
  loop,
  engines,
  progress,
  onScale,
  onFade,
  onDuration,
  onLoop,
  onEngine,
}) {
  const unavailable = spoutStatus && !spoutStatus.available;

  return (
    <div className="mx-auto grid w-full max-w-[760px] gap-7 pb-4">
      <Section title="Output" description="How slides reach Resolume.">
        <Row
          label="Spout output"
          hint={
            unavailable ? (
              <span className="text-destructive">
                The Spout addon failed to load: {spoutStatus.loadError ?? 'unknown error'}
              </span>
            ) : sending ? (
              'Sending now. Every slide change shows up in Resolume immediately.'
            ) : (
              'Off. Press Go live at the top to make the slides available in Resolume.'
            )
          }
        >
          <span
            className={`text-[12px] font-semibold tracking-wide
              ${sending ? 'text-destructive' : 'text-muted-foreground'}`}
          >
            {unavailable ? 'UNAVAILABLE' : sending ? 'LIVE' : 'OFF'}
          </span>
        </Row>
        <Row
          label="Sender name"
          hint="In Resolume, open Sources › Spout and pick this name."
        >
          <CopyField value={senderName} />
        </Row>
        <Row
          label="Scale mode"
          hint={SCALE_MODES.find((m) => m.value === scaleMode)?.hint}
        >
          <Segmented options={SCALE_MODES} value={scaleMode} onChange={onScale} />
        </Row>
      </Section>

      <Section title="Transition" description="What happens between two slides.">
        <Row label="Crossfade" hint="Fade from one slide to the next instead of a hard cut.">
          <Toggle checked={fade} onChange={(v) => onFade(v, fadeDurationMs)} />
        </Row>
        <Row label="Fade length" hint="How long each crossfade takes.">
          <NumberStepper
            value={fadeDurationMs}
            min={0}
            max={5000}
            step={100}
            unit="ms"
            disabled={!fade}
            onCommit={(ms) => onFade(fade, ms)}
          />
        </Row>
      </Section>

      <Section
        title="Autopilot"
        description="Timing for hands-free playback. Turn autopilot on from the Perform tab."
      >
        <Row label="Hold each slide" hint="How long autopilot waits before moving on.">
          <NumberStepper
            value={duration}
            min={0.5}
            max={600}
            step={0.5}
            unit="s"
            onCommit={onDuration}
          />
        </Row>
        <Row
          label="Loop"
          hint="Wrap around at the end of the deck. Off stops autopilot on the last slide."
        >
          <Toggle checked={loop} onChange={onLoop} />
        </Row>
      </Section>

      <Section title="Rendering" description="What turns the file into slide images.">
        <Row
          label="Render engine"
          hint={
            progress
              ? 'Re-rendering the open presentation…'
              : engines && !engines.powerPointAvailable
              ? 'PowerPoint is not installed, so LibreOffice is used. Switching re-renders the open file.'
              : 'PowerPoint matches fonts and effects most faithfully. Switching re-renders the open file.'
          }
        >
          {engines && (
            <Segmented
              value={engines.current}
              onChange={progress ? () => {} : onEngine}
              options={[
                { value: 'libreoffice', label: 'LibreOffice' },
                {
                  value: 'powerpoint',
                  label: 'PowerPoint',
                  disabled: !engines.powerPointAvailable,
                  title: engines.powerPointAvailable
                    ? 'Render with Microsoft PowerPoint'
                    : 'Microsoft PowerPoint is not installed',
                },
              ]}
            />
          )}
        </Row>
      </Section>

      <Section title="Keyboard" description="Work on the Perform tab, as long as no text field has focus.">
        <div className="grid gap-2.5 px-5 py-4 text-[13px] text-muted-foreground">
          <Shortcut keys={['→', '↓', 'PgDn']} label="Next slide" />
          <Shortcut keys={['←', '↑', 'PgUp']} label="Previous slide" />
          <Shortcut keys={['Home']} label="First slide" />
          <Shortcut keys={['End']} label="Last slide" />
        </div>
      </Section>
    </div>
  );
}

function Section({ title, description, children }) {
  return (
    <section className="grid gap-2.5">
      <div className="px-1">
        <h2 className="font-heading text-[15px] font-semibold tracking-tight">{title}</h2>
        <p className="text-[13px] text-muted-foreground">{description}</p>
      </div>
      <div className="divide-y divide-border rounded-lg border border-border bg-card">{children}</div>
    </section>
  );
}

function Row({ label, hint, children }) {
  return (
    <div className="flex items-center justify-between gap-6 px-5 py-4">
      <div className="grid min-w-0 gap-1">
        <span className="text-[13px] font-medium">{label}</span>
        {hint && <span className="text-[12px] leading-snug text-muted-foreground">{hint}</span>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function CopyField({ value }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    const res = await window.api.copyText(value);
    if (!res?.ok) return;
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="flex items-center gap-2">
      <span
        className="rounded-md border border-border bg-secondary/50 px-3 py-1.5 font-mono text-[12px]"
      >
        {value}
      </span>
      <Button variant="ghost" size="icon" onClick={copy} title="Copy sender name">
        {copied ? <Check size={15} className="text-primary-bright" /> : <Copy size={15} />}
      </Button>
    </div>
  );
}
