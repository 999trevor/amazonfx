import type { Route } from "./+types/learning";
import { MyLearning } from "../components/learning/my-learning";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "My Learning - Amazon FX Academy" },
    { name: "description", content: "View your enrolled courses and track your learning progress" },
  ];
}

export default function Learning() {
  return <MyLearning />;
}
