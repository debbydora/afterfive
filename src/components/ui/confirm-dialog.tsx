"use client";

import { useId, type ReactNode } from "react";
import { Button } from "./button";
import { Modal } from "./modal";

/**
 * "Are you sure?" dialog in the Log out dialog's style: title, explanation,
 * Cancel (focused, the safe choice) and a confirm button.
 */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  busy,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const titleId = useId();
  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy={titleId}
      className="max-w-107.5"
    >
      <div className="rounded-3xl bg-white p-4 sm:rounded-[20px]">
        <h2 id={titleId} className="font-serif text-2xl font-semibold">
          {title}
        </h2>
        <div className="mt-2 text-sm">{children}</div>
        <div className="mt-8 flex justify-end gap-4">
          <Button
            variant="outline"
            size="md"
            className="px-5 hover:border-none! hover:bg-black! hover:text-white"
            onClick={onClose}
            autoFocus
          >
            Cancel
          </Button>
          <Button
            size="md"
            className="min-w-35"
            onClick={onConfirm}
            disabled={busy}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
