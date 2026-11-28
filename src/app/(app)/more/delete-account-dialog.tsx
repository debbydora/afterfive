"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PasswordField } from "@/components/ui/fields";
import { FormError } from "@/components/ui/form-error";
import { LoadingModal, Modal } from "@/components/ui/modal";
import { useDeleteAccount } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/errors";

/**
 * Two steps: "Are you sure?" → enter your password → DELETE /me/account.
 * On success the session is cleared and the user lands on the home page.
 */
export function DeleteAccountDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const remove = useDeleteAccount();
  const [step, setStep] = useState<"confirm" | "password">("confirm");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const [formError, setFormError] = useState<string>();

  function close() {
    if (remove.isPending) return;
    onClose();
    // Start fresh next time it opens
    setStep("confirm");
    setPassword("");
    setError(undefined);
    setFormError(undefined);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    setFormError(undefined);
    if (!password) return setError("Enter your password");
    setError(undefined);
    remove.mutate(password, {
      onSuccess: () => {
        toast.success("Your account has been deleted");
        router.replace("/");
      },
      onError: (err) => {
        const field = err instanceof ApiError ? err.fields.password : undefined;
        // 400/401/422 here almost always mean the password was wrong
        const wrong =
          err instanceof ApiError && [400, 401, 422].includes(err.status ?? 0);
        if (field || wrong) {
          setError(field ?? err.message);
          setPassword("");
        } else setFormError(err.message);
      },
    });
  }

  return (
    <>
      <Modal
        open={open && !remove.isPending && !remove.isSuccess}
        onClose={close}
        labelledBy="del-title"
        className="max-w-107.5"
      >
        <div className="rounded-[20px] bg-white p-4">
          <h2 id="del-title" className="font-serif text-2xl font-semibold">
            Delete account
          </h2>
          {step === "confirm" ? (
            <>
              <p className="mt-2 text-sm">
                This permanently removes your profile, matches and chats. This
                can’t be undone.
              </p>
              <div className="mt-8 flex justify-end gap-4">
                <Button variant="outline" size="md" onClick={close} autoFocus>
                  Cancel
                </Button>
                <Button
                  size="md"
                  className="w-35"
                  onClick={() => setStep("password")}
                >
                  Delete
                </Button>
              </div>
            </>
          ) : (
            <form onSubmit={submit} noValidate>
              <p className="mt-2 text-sm">
                Enter your password to confirm you want to delete your account.
              </p>
              <div className="mt-6 space-y-6">
                <FormError message={formError} />
                <PasswordField
                  label="Password"
                  autoComplete="current-password"
                  required
                  autoFocus
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  error={error}
                />
              </div>
              <div className="mt-8 flex justify-end gap-4">
                <Button variant="outline" size="md" onClick={close}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="md"
                  className="w-35"
                  disabled={remove.isPending}
                >
                  Delete account
                </Button>
              </div>
            </form>
          )}
        </div>
      </Modal>
      <LoadingModal open={remove.isPending} label="Deleting your account" />
    </>
  );
}
