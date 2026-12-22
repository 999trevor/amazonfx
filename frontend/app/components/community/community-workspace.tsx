import { DirectMessages } from "./direct-messages";

export function CommunityWorkspace() {
  return (
    <section className="community-workspace">
      <header className="community-workspace-header">
        <div>
          <span className="eyebrow dark-eyebrow">PRIVATE MEMBER SPACE</span>
          <h1>Community</h1>
          <p>Chat privately using member IDs. Your real name and location are not shown here.</p>
        </div>
      </header>
      <DirectMessages />
    </section>
  );
}
