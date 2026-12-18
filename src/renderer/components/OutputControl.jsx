import { Broadcast, Stop, Warning } from '@phosphor-icons/react';
import Button from './ui/Button.jsx';

// The one control that decides whether Resolume sees anything. It lives in the
// header next to the tabs, so going live never needs a tab switch mid-set.
// Sized to fit the 48px title bar.
export default function OutputControl({ status, sending, onToggle }) {
  if (status && !status.available) {
    return (
      <span
        className="flex h-8 items-center gap-1.5 rounded-md border border-destructive/40
          bg-destructive/15 px-3 text-[12px] text-destructive"
        title={status.loadError ?? undefined}
      >
        <Warning size={14} weight="fill" /> Spout unavailable
      </span>
    );
  }

  if (!sending) {
    return (
      <Button size="sm" onClick={onToggle} disabled={!status} title="Start sending to Resolume">
        <Broadcast size={15} /> Go live
      </Button>
    );
  }

  return (
    <div className="flex items-center gap-1.5">
      <span
        className="flex h-8 items-center gap-2 rounded-md border border-destructive/40
          bg-destructive/15 px-3 text-[12px] font-semibold tracking-wide text-destructive"
        title={`Sending to Resolume as “${status.senderName}”`}
      >
        <span className="size-2 animate-pulse rounded-full bg-destructive" />
        LIVE
      </span>
      <Button variant="outline" size="sm" onClick={onToggle} title="Stop sending to Resolume">
        <Stop size={13} weight="fill" /> Stop
      </Button>
    </div>
  );
}
