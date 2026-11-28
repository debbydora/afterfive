import type { Metadata } from "next";
import { LegalPage } from "../legal-page";

export const metadata: Metadata = {
  title: "Terms and Conditions",
  description: "The terms that apply when you use Afterfive.",
  alternates: { canonical: "/terms" },
};

export default function Terms() {
  return (
    <LegalPage title="Terms and Conditions">
      <p>Placeholder copy — replace with your legal team’s final terms before launch.</p>
      <h2>Eligibility</h2>
      <p>You must be at least 18 years old and employed to create an Afterfive account.</p>
      <h2>Workplace verification</h2>
      <p>We verify your workplace through your work email or LinkedIn. Your employer never sees your profile.</p>
      <h2>Community guidelines</h2>
      <p>Be respectful. Harassment, impersonation and spam lead to removal.</p>
    </LegalPage>
  );
}
