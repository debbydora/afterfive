"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { signOut } from "@/lib/auth";

export function LogoutDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy="logout-title"
      className="max-w-107.5"
    >
      <div className="rounded-3xl bg-white p-4 sm:rounded-[20px]">
        <h2 id="logout-title" className="font-serif text-2xl font-semibold">
          Log out
        </h2>
        <p className="mt-2 text-sm">
          Are you sure you want to log out of your account?
        </p>
        <div className="mt-8 flex justify-end gap-4">
          <Button
            variant="outline"
            size="md"
            className="px-5 hover:bg-black! hover:border-none! hover:text-white"
            onClick={onClose}
            autoFocus
          >
            Cancel
          </Button>
          <Button
            size="md"
            className="w-35"
            onClick={() => {
              signOut();
              router.push("/");
            }}
          >
            Log out
          </Button>
        </div>
      </div>
    </Modal>
  );
}
