import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/landing.tsx"),
  route("dashboard", "routes/dashboard.tsx"),
  route("learning", "routes/learning.tsx"),
  route("courses/:courseId", "routes/course-details.tsx"),
  route("course/:courseId", "routes/course.tsx"),
  route("payment/return", "routes/payment-return.tsx"),
  route("bot-payment/return", "routes/bot-payment-return.tsx"),
  route("community", "routes/community.tsx"),
  route("reset-password", "routes/reset-password.tsx"),
  route("admin", "routes/admin.tsx"),
] satisfies RouteConfig;
