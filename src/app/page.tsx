import { Welcome } from "@/components/auth/welcome";
import { SplashIntro } from "@/components/splash-intro";
import type { Metadata } from "next";
import { SITE } from "@/lib/data";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      name: SITE.name,
      url: SITE.url,
      logo: `${SITE.url}/icon.svg`,
    },
    {
      "@type": "WebSite",
      name: SITE.name,
      url: SITE.url,
      description: SITE.description,
      inLanguage: "en",
    },
    {
      "@type": "WebApplication",
      name: SITE.name,
      url: SITE.url,
      applicationCategory: "SocialNetworkingApplication",
      operatingSystem: "Web, iOS, Android",
      description: SITE.description,
      offers: { "@type": "Offer", price: "0", priceCurrency: "NGN" },
    },
  ],
};

export default function Landing() {
  return (
    <>
      <script
        type="application/ld+json"
        // "<" escaped so the JSON can never close the <script> tag
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <main id="main">
        <Welcome />
      </main>
      <SplashIntro redirectTo="/login" redirectDesktopOnly />
    </>
  );
}
