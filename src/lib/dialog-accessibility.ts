import { useEffect, useRef, type RefObject } from "react";

const dialogs: HTMLElement[] = [];
const controls = 'button, a[href], input, select, textarea, [tabindex], [contenteditable="true"]';

/** Only the top dialog handles keys; closing restores the previous focus. */
export function useDialogAccessibility(
  ref: RefObject<HTMLDivElement | null>,
  onClose: () => void,
  active = true,
) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const dialog = ref.current;
    if (!active || !dialog) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogs.push(dialog);
    dialog.focus({ preventScroll: true });
    const items = () =>
      [...dialog.querySelectorAll<HTMLElement>(controls)].filter(
        (el) =>
          el.tabIndex >= 0 &&
          !el.matches(':disabled, [hidden], input[type="hidden"]') &&
          !el.closest("[inert]") &&
          getComputedStyle(el).display !== "none" &&
          getComputedStyle(el).visibility !== "hidden",
      );
    const onKey = (event: KeyboardEvent) => {
      if (dialogs.at(-1) !== dialog) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        close.current();
      } else if (event.key === "Tab") {
        const list = items();
        const first = list[0];
        const last = list.at(-1);
        if (!first || !last) {
          event.preventDefault();
          dialog.focus();
        } else if (
          !dialog.contains(document.activeElement) ||
          document.activeElement === dialog ||
          (event.shiftKey && document.activeElement === first) ||
          (!event.shiftKey && document.activeElement === last)
        ) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
      }
    };
    const onFocus = (event: FocusEvent) => {
      if (
        dialogs.at(-1) === dialog &&
        event.target instanceof Node &&
        !dialog.contains(event.target)
      ) {
        dialog.focus({ preventScroll: true });
      }
    };
    window.addEventListener("keydown", onKey, true);
    document.addEventListener("focusin", onFocus);
    return () => {
      const top = dialogs.at(-1) === dialog;
      const index = dialogs.indexOf(dialog);
      if (index >= 0) dialogs.splice(index, 1);
      window.removeEventListener("keydown", onKey, true);
      document.removeEventListener("focusin", onFocus);
      if (top) {
        const fallback =
          dialogs.at(-1) ?? document.querySelector<HTMLElement>('button[aria-label="Cerca"]');
        (previous?.isConnected && previous !== document.body ? previous : fallback)?.focus({
          preventScroll: true,
        });
      }
    };
  }, [active, ref]);
}
