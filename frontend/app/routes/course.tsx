import type { Route } from "./+types/course";
import { CourseLessons } from "../components/learning/course-lessons";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Course Lessons - Amazon FX Academy" },
    { name: "description", content: "View and learn course lessons" },
  ];
}

export default function CoursePage({ params }: Route.ComponentProps) {
  const courseId = params.courseId;
  return <CourseLessons courseId={courseId} />;
}
