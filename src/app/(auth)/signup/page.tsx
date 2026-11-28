import type { Metadata } from "next";
import { SignupFlow } from "./signup-flow";

export const metadata: Metadata = {
  title: "Create your account",
  description:
    "Join Afterfive in minutes. Verify your workplace with your work email or LinkedIn and start meeting busy professionals.",
  alternates: { canonical: "/signup" },
};

export default function SignupPage() {
  return <SignupFlow />;
}
