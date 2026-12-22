export type Account = {
  id: number;
  name: string;
  email: string;
  role: "member" | "admin";
  public_id?: string;
};

export type Course = {
  id: number;
  title: string;
  description: string;
  level: "beginner" | "intermediate" | "advanced";
  estimated_minutes: number;
};

export type IconName =
  | "grid"
  | "book"
  | "graduation"
  | "chart"
  | "journal"
  | "tool"
  | "bot"
  | "users"
  | "settings"
  | "search"
  | "bell"
  | "arrow"
  | "chevron"
  | "clock"
  | "play"
  | "music"
  | "plus"
  | "external"
  | "check"
  | "download"
  | "close"
  | "send"
  | "share"
  | "award"
  | "dollar"
  | "message"
  | "phone"
  | "shield"
  | "dots"
  | "refresh"
  | "sidebar"
  | "logout";
