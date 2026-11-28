export type Industry =
  | "Fintech"
  | "Tech"
  | "Banking"
  | "Legal"
  | "Consulting"
  | "Education"
  | "Media"
  | "Other";

export const INDUSTRIES: { name: Industry; emoji: string }[] = [
  { name: "Fintech", emoji: "💰" },
  { name: "Tech", emoji: "💻" },
  { name: "Banking", emoji: "🏦" },
  { name: "Legal", emoji: "⚖️" },
  { name: "Consulting", emoji: "📊" },
  { name: "Education", emoji: "📚" },
  { name: "Media", emoji: "📸" },
  { name: "Other", emoji: "💭" },
];

export type Profile = {
  id: string;
  firstName: string;
  age: number;
  role: string;
  company: string;
  industry: Industry;
  bio: string;
  interests: string[];
  avatar: string;
  cover: string;
  gallery: string[];
  /** From the API: I already liked them */
  isLiked?: boolean;
  /** From the API: set when we're matched (opens /chats/{matchId}) */
  matchId?: string | null;
};

const amaraGallery = [
  "/images/amara-g1.webp",
  "/images/amara-g2.webp",
  "/images/amara-g3.webp",
  "/images/amara-g4.webp",
];

const amaraBase = {
  firstName: "Amara",
  age: 29,
  role: "Senior Product Manager",
  company: "Flutterwave",
  bio: "Ships products by day, hunting the best jollof in Lekki by night. Looking for someone who gets that calendars....",
  interests: ["Brunch", "Afrobeats", "Tech", "Gaming", "Books"],
  avatar: "/images/amara-avatar.webp",
  gallery: [...amaraGallery, ...amaraGallery.slice().reverse()],
};

// Mock data mirroring the prototype. Replace with API data.
export const PROFILES: Profile[] = [
  {
    id: "amara",
    industry: "Fintech",
    cover: "/images/amara-1.webp",
    ...amaraBase,
  },
  {
    id: "amara-2",
    industry: "Tech",
    cover: "/images/amara-g3.webp",
    ...amaraBase,
  },
  {
    id: "amara-3",
    industry: "Banking",
    cover: "/images/amara-g2.webp",
    ...amaraBase,
  },
  {
    id: "amara-4",
    industry: "Consulting",
    cover: "/images/amara-g4.webp",
    ...amaraBase,
  },
];

export function getProfile(id: string) {
  return PROFILES.find((p) => p.id === id);
}

export const ME = {
  firstName: "Alex",
  lastName: "Eguson",
  role: "Head of Engineering",
  company: "Paystack",
  bio: "Leading engineering teams by day, exploring Lekki’s best jollof by night. Looking for someone who gets that scaling teams takes balance.",
  interests: ["Brunch", "Afrobeats", "Tech", "Gaming", "Books"],
  avatar: "/images/alex-avatar.webp",
  likes: 16,
  gallery: [
    "/images/alex-g1.webp",
    "/images/alex-g2.webp",
    "/images/alex-g3.webp",
    "/images/alex-g4.webp",
    "/images/alex-g2.webp",
    "/images/alex-g4.webp",
    "/images/alex-g1.webp",
    "/images/alex-g3.webp",
  ],
};

export type Notification = {
  id: string;
  title: string;
  body: string;
  time: string;
  unread: boolean;
  href?: string;
};

export const NOTIFICATIONS: Notification[] = [
  {
    id: "n1",
    title: "New Message from Amara",
    body: "I’m free after 7 😊",
    time: "12:15pm",
    unread: true,
    href: "/chats/amara",
  },
  {
    id: "n2",
    title: "New Message from Amara",
    body: "I’m free after 7 😊",
    time: "12:15pm",
    unread: true,
    href: "/chats/amara",
  },
  {
    id: "n3",
    title: "New Message from Amara",
    body: "I’m free after 7 😊",
    time: "12:15pm",
    unread: true,
    href: "/chats/amara",
  },
  {
    id: "n4",
    title: "Feature Update",
    body: "Lorem ipsum dolor sit amet.",
    time: "12:15pm",
    unread: false,
  },
  {
    id: "n5",
    title: "Feature Update",
    body: "Lorem ipsum dolor sit amet.",
    time: "12:15pm",
    unread: false,
  },
];

export type Message = {
  id: string;
  from: "me" | "them";
  text: string;
  time: string;
  read?: boolean;
  /** Delivery state of my messages: one tick, two ticks, read */
  status?: "sent" | "delivered" | "read";
  /** Data URL of an attached photo */
  image?: string;
  /** Call log entry instead of a normal text */
  call?: { type: "voice" | "video"; duration: number; missed?: boolean };
};


export const SITE = {
  name: "Afterfive",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "https://afterfive.app",
  tagline: "Love beyond the 9-to-5",
  description:
    "Afterfive is dating for busy professionals. Every member’s workplace is verified, so you only meet people with a real 9–5.",
};
