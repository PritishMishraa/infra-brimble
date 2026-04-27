import { useEffect, useId, useRef, type ReactNode } from "react";

type Variant = "destructive" | "default";

interface Props {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description?: ReactNode;
  confirmText?: string;
  cancelText?: string;
  variant?: Variant;
  isPending?: boolean;
}

export const ConfirmDialog = ({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmText = "Confirm",
  cancelText = "Cancel",
  variant = "default",
  isPending = false,
}: Props) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      const target = variant === "destructive" ? cancelRef : confirmRef;
      target.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, variant]);

  // Sync ESC / programmatic close back to the parent.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handler = () => onClose();
    dialog.addEventListener("close", handler);
    return () => dialog.removeEventListener("close", handler);
  }, [onClose]);

  const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (isPending) return;
    if (e.target === e.currentTarget) onClose();
  };

  const handleCancel = (e: React.SyntheticEvent<HTMLDialogElement>) => {
    if (isPending) e.preventDefault();
  };

  const confirmClasses =
    variant === "destructive"
      ? "bg-rose-600 text-white hover:bg-rose-500 active:bg-rose-700 focus-visible:ring-rose-400/70"
      : "bg-sky-600 text-white hover:bg-sky-500 active:bg-sky-700 focus-visible:ring-sky-400/70";

  return (
    <dialog
      ref={dialogRef}
      className="app-dialog"
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onClick={handleBackdropClick}
      onCancel={handleCancel}
    >
      <div className="app-dialog-card overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 shadow-2xl shadow-black/50">
        <div className="px-5 pt-5 pb-4">
          <h2
            id={titleId}
            className="text-base font-semibold text-zinc-100"
          >
            {title}
          </h2>
          {description ? (
            <div
              id={descId}
              className="mt-1.5 text-sm leading-relaxed text-zinc-400"
            >
              {description}
            </div>
          ) : null}
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-zinc-800 bg-zinc-950/40 px-4 py-3">
          <button
            ref={cancelRef}
            type="button"
            disabled={isPending}
            onClick={onClose}
            className="rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition-[transform,background-color,border-color] duration-150 ease-out hover:bg-zinc-800 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-900 focus-visible:ring-zinc-400/70 focus-visible:outline-none"
          >
            {cancelText}
          </button>
          <button
            ref={confirmRef}
            type="button"
            disabled={isPending}
            onClick={onConfirm}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold shadow-sm transition-[transform,background-color] duration-150 ease-out active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-900 focus-visible:outline-none ${confirmClasses}`}
          >
            {isPending ? (
              <>
                <span
                  aria-hidden="true"
                  className="h-3 w-3 animate-spin rounded-full border-[1.5px] border-current border-t-transparent"
                />
                <span>Working…</span>
              </>
            ) : (
              confirmText
            )}
          </button>
        </div>
      </div>
    </dialog>
  );
};
