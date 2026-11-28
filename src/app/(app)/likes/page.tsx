import type { Metadata } from "next";
import { LikesView } from "./likes-view";

export const metadata: Metadata = { title: "Likes" };

export default function LikesPage() {
  return <LikesView />;
}
