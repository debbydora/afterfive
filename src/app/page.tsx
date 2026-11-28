import { Welcome } from "@/components/auth/welcome";
import { SplashIntro } from "@/components/splash-intro";
import { SITE } from "@/lib/data";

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
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <h1 className="sr-only">{SITE.name}</h1>
      <Welcome />
      <SplashIntro redirectTo="/login" redirectDesktopOnly />
    </>
  );
}
