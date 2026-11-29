import type { Route } from "./+types/community";
import { CommunityFeed } from "../components/community/community-feed";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Community Feed - Amazon FX Academy" },
    { name: "description", content: "Connect with traders, share insights, and learn together" },
  ];
}

export default function Community() {
  return <CommunityFeed />;
}
