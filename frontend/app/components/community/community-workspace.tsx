import { useState } from "react";
import { CommunityFeed } from "./community-feed";
import { DirectMessages } from "./direct-messages";
import { ForumComplete } from "./forum-complete";
import { Recommendations } from "./recommendations";
import { TrendingFeed } from "./trending-feed";
import { TrendingHashtags } from "./trending-hashtags";

type CommunitySection = "feed" | "forums" | "messages" | "discover";

const sections: Array<{ id: CommunitySection; label: string; description: string }> = [
  { id: "feed", label: "Community feed", description: "Share ideas and discuss the markets." },
  { id: "forums", label: "Forums", description: "Ask questions and learn from other traders." },
  { id: "messages", label: "Messages", description: "Continue your private conversations." },
  { id: "discover", label: "Discover", description: "Find popular discussions, topics, and traders." },
];

export function CommunityWorkspace({ currentUserId }: { currentUserId: number }) {
  const [activeSection, setActiveSection] = useState<CommunitySection>("feed");
  const active = sections.find((section) => section.id === activeSection) ?? sections[0];

  return (
    <section className="community-workspace">
      <header className="community-workspace-header">
        <div>
          <span className="eyebrow dark-eyebrow">LEARN TOGETHER</span>
          <h1>Community</h1>
          <p>{active.description}</p>
        </div>
      </header>

      <nav className="community-workspace-nav" aria-label="Community sections">
        {sections.map((section) => (
          <button
            key={section.id}
            type="button"
            className={activeSection === section.id ? "active" : ""}
            aria-current={activeSection === section.id ? "page" : undefined}
            onClick={() => setActiveSection(section.id)}
          >
            {section.label}
          </button>
        ))}
      </nav>

      <div className="community-workspace-content">
        {activeSection === "feed" && <CommunityFeed />}
        {activeSection === "forums" && <ForumComplete />}
        {activeSection === "messages" && <DirectMessages currentUserId={currentUserId} />}
        {activeSection === "discover" && (
          <div className="community-discovery-grid">
            <TrendingFeed />
            <div className="community-discovery-aside">
              <TrendingHashtags />
              <Recommendations />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
