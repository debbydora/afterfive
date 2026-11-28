import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Log in",
  description:
    "Log in to Afterfive — dating for busy professionals with verified workplaces.",
  alternates: { canonical: "/login" },
};

export default function LoginPage() {
  return (
    <AuthShell backHref="/" hideBackDesktop>
      <LoginForm />
    </AuthShell>
  );
}
