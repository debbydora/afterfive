import type { Metadata } from "next";
import { LegalPage } from "../legal-page";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How Afterfive collects, uses and protects your data.",
  alternates: { canonical: "/privacy" },
};

export default function Privacy() {
  return (
    <LegalPage title="Privacy Policy">
      <p>Placeholder copy — replace with your final privacy policy before launch.</p>
      <h2>What we collect</h2>
      <p>Your name, age, photos, job title, company and the preferences you set.</p>
      <h2>Your employer</h2>
      <p>Work emails are used only to verify where you work. Turn on “Hide From Colleagues” to stay invisible to people at your company.</p>
    </LegalPage>
  );
}
