import type { Route } from "./+types/community";
import { AuthGuard } from "../components/auth/auth-guard";
import { CommunityWorkspace } from "../components/community/community-workspace";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Private Community - Amazon FX Academy" },
    { name: "description", content: "Chat privately with AmazonFX members using member IDs." },
  ];
}

export default function Community() {
  return <AuthGuard><CommunityWorkspace /></AuthGuard>;
}
