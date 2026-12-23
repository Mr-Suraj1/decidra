import { useLayoutEffect, useRef } from "react";
import Icon from "./Icon";

export default function Panel({ label, active, close, children }: {
  label: "Sources" | "History"; active?: string; close: () => void; children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const opener = document.activeElement;
    dialog.showModal();
    const target = active && document.getElementById(active);
    if (target) {
      target.focus({ preventScroll: true });
      target.scrollIntoView?.({ block: "center" });
    }
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
    };
  }, [active]);
  return (
    <dialog ref={ref} aria-label={label} className={label === "History" ? "drawer" : "sourcePanel"}
      onCancel={close} onClick={e => { if (e.target === e.currentTarget) close(); }}>
      <div className="panelBody">
        <button className="panelClose" aria-label={"Close " + label} onClick={close}><Icon name="close" /></button>
        {children}
      </div>
    </dialog>
  );
}
