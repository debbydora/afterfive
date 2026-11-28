import type { Metadata } from "next";
import { ForgotFlow } from "./forgot-flow";

export const metadata: Metadata = {
  title: "Forgot password",
  description: "Reset your Afterfive password.",
  alternates: { canonical: "/forgot-password" },
  robots: { index: false, follow: true },
};

export default function ForgotPasswordPage() {
  return <ForgotFlow />;
}
