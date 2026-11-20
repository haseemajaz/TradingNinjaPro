import { useEffect, useRef, type KeyboardEvent } from "react";

/** Targeted keyboard handling for one mounted modal; not a full accessibility layer. */
export function useDialogFocus(open: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    ref.current?.focus();
    return () => {
      if (previous?.isConnected && previous !== document.body) previous.focus();
      else document.querySelector<HTMLElement>('[aria-label="Open trading panel"]')?.focus();
    };
  }, [open]);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>, close: () => void, busy: boolean) => {
    if (event.key === "Escape" && !busy) { event.preventDefault(); event.stopPropagation(); close(); return; }
    if (event.key !== "Tab") return;
    const controls = Array.from(ref.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])') ?? []);
    if (!controls.length) { event.preventDefault(); return; }
    const first = controls[0]!; const last = controls[controls.length - 1]!;
    if (event.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  };
  return { ref, onKeyDown };
}
