import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import type { Route } from "./+types/landing";
import { AuthDialog } from "../components/auth/auth-dialog";
import { BrandMark } from "../components/ui/brand-mark";
import { Icon } from "../components/ui/icon";
import { API_URL } from "../lib/api";
import type { Account } from "../types";

const learningPaths = [
  { number: "01", title: "Learn the foundations", detail: "Clear, structured courses from beginner to advanced.", icon: "book" as const },
  { number: "02", title: "Practice with purpose", detail: "Build a repeatable process with thoughtful tools and a journal.", icon: "tool" as const },
  { number: "03", title: "Reflect and improve", detail: "Review your decisions, learn from patterns, and keep growing.", icon: "chart" as const },
];

const platformHighlights = [
  "Courses and classes",
  "Practical learning tools",
  "A journal for reflection",
  "A community of learners",
];

const features = [
  { icon: "book" as const, title: "Courses", detail: "Follow structured lessons and quizzes at your own pace. Any course fees are shown before checkout." },
  { icon: "graduation" as const, title: "Live and recorded classes", detail: "Join scheduled sessions, revisit recorded lessons, and keep track of your learning progress." },
  { icon: "tool" as const, title: "Practical tools", detail: "Explore educational calculators for position size, pips, margin, and risk/reward planning." },
  { icon: "journal" as const, title: "Trading journal", detail: "Record decisions, entries, exits, and risk, then review your notes and patterns over time." },
  { icon: "users" as const, title: "Community and resources", detail: "Take part in educational discussions, learning groups, and challenges with other members." },
  { icon: "bot" as const, title: "Optional bot marketplace", detail: "Review subscription terms, compatibility, setup details, and risks before considering a bot." },
];

const platformGuide = [
  {
    title: "Learn",
    summary: "Build your understanding at a steady pace.",
    detail: "Choose structured lessons and quizzes, or join a live session and revisit its recording.",
    points: ["Self-paced courses and quizzes", "Live and recorded classes", "Course fees shown before checkout"],
  },
  {
    title: "Practice",
    summary: "Use tools to plan and reflect.",
    detail: "Explore educational calculators, then record decisions and review your notes in a trading journal.",
    points: ["Position size, pips, margin, and risk/reward calculators", "Journal entries for decisions, entries, exits, and risk", "Review notes and patterns over time"],
  },
  {
    title: "Connect",
    summary: "Learn alongside a community.",
    detail: "Join educational discussions, learning groups, and challenges. Optional bot subscriptions are separate from learning tools.",
    points: ["Community discussions and learning groups", "Optional bot marketplace", "Review terms, compatibility, setup, and risks before subscribing"],
  },
];

const marketTopics = [
  { code: "FX", title: "Forex" },
  { code: "IDX", title: "Indices" },
  { code: "COM", title: "Commodities" },
  { code: "CRY", title: "Crypto" },
] as const;

type SocialPlatform = "telegram" | "tiktok" | "whatsapp";
type SocialLink = { platform: SocialPlatform; url: string };

const socialPresentation: Record<SocialPlatform, { name: string; detail: string; icon: "send" | "music" | "phone" }> = {
  telegram: { name: "Telegram", detail: "Join our community", icon: "send" },
  tiktok: { name: "TikTok", detail: "Follow our videos", icon: "music" },
  whatsapp: { name: "WhatsApp", detail: "Chat with us", icon: "phone" },
};

function isSocialPlatform(platform: string): platform is SocialPlatform {
  return platform === "telegram" || platform === "tiktok" || platform === "whatsapp";
}

function MarketIllustration({ code }: { code: (typeof marketTopics)[number]["code"] }) {
  if (code === "FX") {
    return (
      <svg viewBox="0 0 160 100" aria-hidden="true">
        <circle cx="45" cy="50" r="25" fill="#f8f1e3" stroke="#c79a3b" strokeWidth="2" />
        <circle cx="115" cy="50" r="25" fill="#f8f1e3" stroke="#c79a3b" strokeWidth="2" />
        <text x="45" y="58" fill="#815f18" fontSize="24" fontWeight="700" textAnchor="middle">€</text>
        <text x="115" y="58" fill="#263449" fontSize="24" fontWeight="700" textAnchor="middle">$</text>
        <path d="M72 40h16l-5-5m5 5-5 5M88 60H72l5 5m-5-5 5-5" fill="none" stroke="#815f18" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" />
      </svg>
    );
  }

  if (code === "IDX") {
    return (
      <svg viewBox="0 0 160 100" aria-hidden="true">
        <path d="M25 78h110M25 58h110M25 38h110" stroke="#d7c8a9" strokeWidth="1" />
        <rect x="38" y="53" width="13" height="25" rx="3" fill="#d9b45c" />
        <rect x="62" y="43" width="13" height="35" rx="3" fill="#c79a3b" />
        <rect x="86" y="33" width="13" height="45" rx="3" fill="#b98228" />
        <rect x="110" y="24" width="13" height="54" rx="3" fill="#815f18" />
        <path d="m36 49 30-12 25 1 32-19" fill="none" stroke="#263449" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" />
        <circle cx="123" cy="19" r="4" fill="#c79a3b" />
      </svg>
    );
  }

  if (code === "COM") {
    return (
      <svg viewBox="0 0 160 100" aria-hidden="true">
        <path d="m40 64 18-21h53l17 21-18 17H57L40 64Z" fill="#e6c46f" stroke="#b98228" strokeLinejoin="round" strokeWidth="2" />
        <path d="m40 64 39 5 49-5M58 43l21 26 32-26" fill="none" stroke="#b98228" strokeLinejoin="round" strokeWidth="2" />
        <path d="m54 40 14-16h38l14 16-14 14H68L54 40Z" fill="#f1d98c" stroke="#c79a3b" strokeLinejoin="round" strokeWidth="2" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 160 100" aria-hidden="true">
      <circle cx="80" cy="50" r="34" fill="#e9c96f" stroke="#b98228" strokeWidth="2" />
      <circle cx="80" cy="50" r="26" fill="none" stroke="#f8f1e3" strokeWidth="2" />
      <text x="80" y="61" fill="#263449" fontSize="37" fontWeight="700" textAnchor="middle">₿</text>
      <path d="M121 22h15m-7-7 7 7-7 7" fill="none" stroke="#815f18" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
    </svg>
  );
}

const faqs = [
  { question: "Is this platform suitable for beginners?", answer: "Absolutely! We offer structured courses starting from the fundamentals, designed specifically for those new to trading. Our beginner path covers everything from basic terminology to fundamental analysis." },
  { question: "Do I need to fund a trading account?", answer: "No broker deposit is required to use the learning and practice tools. Some courses and optional bot subscriptions may have separate fees, which are shown before checkout." },
  { question: "Can I track my learning progress?", answer: "Yes! Your dashboard shows your course completion, module progress, and journal entries. You can see exactly where you are in your learning journey and what's next." },
  { question: "Are the market prices live?", answer: "Sample watchlist figures are illustrative, not live trading quotes. Check the market-data status in the platform and consult a current data provider before making decisions." },
];

export function meta({}: Route.MetaArgs) {
  return [
    { title: "AmazonFX — Learn. Practice. Improve." },
    { name: "description", content: "A thoughtful home for trading education, practice tools, and analysis." },
  ];
}

export default function Landing() {
  const navigate = useNavigate();
  const [authOpen, setAuthOpen] = useState(false);
  const [account, setAccount] = useState<Account | null>(null);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(null);
  const [selectedGuideIndex, setSelectedGuideIndex] = useState(0);
  const [socialLinks, setSocialLinks] = useState<SocialLink[]>([]);
  const [socialLinksError, setSocialLinksError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const checkSession = async () => {
      try {
        const response = await fetch(`${API_URL}/api/auth/me`, { 
          credentials: "include", 
          signal: controller.signal 
        });
        
        if (response.ok) {
          const result = await response.json() as { user: Account };
          setAccount(result.user);
        } else {
          // Clear account if auth check fails
          setAccount(null);
        }
      } catch (error: unknown) {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          console.error("Could not check the current session:", error);
          setAccount(null);
        }
      }
    };

    checkSession();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    async function loadSocialLinks() {
      try {
        const response = await fetch(`${API_URL}/api/social-links`, { signal: controller.signal });
        const result = await response.json() as {
          links?: Array<{ platform: string; url: string }>;
          error?: string;
        };
        if (!response.ok) throw new Error(result.error ?? `Request failed (${response.status}).`);
        if (!Array.isArray(result.links)) throw new Error("The social links response was invalid.");
        setSocialLinks(result.links.filter((link): link is SocialLink => (
          isSocialPlatform(link.platform) && typeof link.url === "string"
        )));
        setSocialLinksError("");
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        console.error("Could not load social links:", error);
        setSocialLinksError("Social links are currently unavailable.");
      }
    }

    void loadSocialLinks();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const sections = document.querySelectorAll<HTMLElement>(".landing-reveal");
    if (!("IntersectionObserver" in window)) {
      sections.forEach((section) => section.classList.add("is-visible"));
      return;
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -32px 0px" });

    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [socialLinks.length, socialLinksError]);

  const continueToDashboard = () => {
    if (account) navigate("/dashboard");
    else setAuthOpen(true);
  };

  const toggleFaq = (index: number) => {
    setOpenFaqIndex(openFaqIndex === index ? null : index);
  };

  return (
    <main className="landing-page">
      <header className="landing-header">
        <div className="landing-container landing-header-inner">
          <a href="/" className="landing-brand" aria-label="AmazonFX home"><BrandMark /></a>
          <nav className="landing-nav" aria-label="Landing page navigation">
            <a href="#approach">Our approach</a>
            <a href="#learning">Learning paths</a>
            <button className="landing-signin landing-admin" onClick={() => navigate("/admin-login")}>Admin</button>
            <button className="landing-signin" onClick={continueToDashboard}>{account ? "Open dashboard" : "Sign in"}</button>
          </nav>
        </div>
      </header>

      <section className="landing-highlights" aria-label="Platform highlights">
        <div className="landing-container landing-highlights-inner">
          {platformHighlights.map((highlight) => <span key={highlight}>{highlight}</span>)}
        </div>
      </section>

      <section className="landing-hero">
        <div className="landing-container landing-hero-inner">
          <div className="landing-hero-copy">
            <span className="eyebrow"><span className="landing-live-dot" /> A SPACE TO LEARN AND PRACTICE</span>
            <h1>Learn the markets.<br /><span>Build your process.</span></h1>
            <p className="landing-lead">Structured trading education, practical tools, and space to reflect—so you can learn at your own pace and build disciplined habits.</p>
            <div className="landing-actions">
              <button className="primary-button landing-primary" onClick={continueToDashboard}>{account ? "Go to your dashboard" : "Start learning"} <Icon name="arrow" size={16} /></button>
              <a className="landing-secondary" href="#platform-guide">Explore the platform <Icon name="chevron" size={15} /></a>
            </div>
            <p className="landing-disclaimer">Education first. No promises of profits or guaranteed results.</p>
          </div>
          <div className="landing-visual">
            <img
              className="landing-hero-image"
              src="/images/landing-hero.jpg"
              alt="Forex trading illustration with a glowing digital globe and market screens"
              width={678}
              height={452}
              fetchPriority="high"
            />
          </div>
        </div>
      </section>

      <a href="#approach" className="scroll-indicator" aria-label="Scroll down">
        <span className="scroll-line"></span>
        <span className="scroll-text">Scroll to explore</span>
      </a>

      <section className="landing-proof landing-reveal" id="approach">
        <div className="landing-container landing-proof-grid">
          <div><span>ONE ECOSYSTEM</span><strong>Learning, tools & reflection</strong></div>
          <div><span>BUILT FOR REAL PROGRESS</span><strong>Practice at your own pace</strong></div>
          <div><span>EDUCATION FIRST</span><strong>Risk-aware by design</strong></div>
        </div>
      </section>

      <section className="landing-guide landing-reveal" id="platform-guide" aria-labelledby="landing-guide-title">
        <div className="landing-container">
          <div className="landing-section-heading">
            <span className="eyebrow dark-eyebrow">A GUIDE TO THE PLATFORM</span>
            <h2 id="landing-guide-title">Choose what you want to explore.</h2>
            <p>Get a closer look at the learning, practice, and community resources available on AmazonFX.</p>
          </div>
          <div className="landing-guide-layout">
            <div className="landing-guide-tabs" role="group" aria-label="Choose a platform topic">
              {platformGuide.map((guide, index) => (
                <button
                  className="landing-guide-tab"
                  type="button"
                  aria-pressed={selectedGuideIndex === index}
                  key={guide.title}
                  onClick={() => setSelectedGuideIndex(index)}
                >
                  <span className="landing-guide-number">0{index + 1}</span>
                  <span className="landing-guide-tab-copy">
                    <strong>{guide.title}</strong>
                    <span>{guide.summary}</span>
                  </span>
                </button>
              ))}
            </div>
            <article className="landing-guide-panel" aria-live="polite">
              <span className="landing-guide-kicker">EXPLORE {platformGuide[selectedGuideIndex].title.toUpperCase()}</span>
              <h3>{platformGuide[selectedGuideIndex].summary}</h3>
              <p>{platformGuide[selectedGuideIndex].detail}</p>
              <ul>
                {platformGuide[selectedGuideIndex].points.map((point) => <li key={point}>{point}</li>)}
              </ul>
            </article>
          </div>
        </div>
      </section>

      <section className="landing-markets landing-reveal" aria-labelledby="landing-markets-title">
        <div className="landing-container">
          <div className="landing-section-heading">
            <span className="eyebrow dark-eyebrow">MARKET TOPICS</span>
            <h2 id="landing-markets-title">Explore the markets, one topic at a time.</h2>
            <p>Learning content and market tools may cover these areas. Availability varies across the platform.</p>
          </div>
          <div className="landing-market-grid">
            {marketTopics.map((topic) => (
              <article className="landing-market-card" key={topic.code}>
                <div className="landing-market-art">
                  <MarketIllustration code={topic.code} />
                </div>
                <h3>{topic.title}</h3>
                <span className="landing-market-caption">Education and market tools</span>
              </article>
            ))}
          </div>
          <p className="landing-market-note">Educational information only. Sample watchlist values are illustrative, not live trading quotes.</p>
        </div>
      </section>

      <section className="landing-features landing-reveal">
        <div className="landing-container">
          <div className="landing-section-heading">
            <span className="eyebrow dark-eyebrow">WHAT YOU'LL FIND INSIDE</span>
            <h2>Learn, practice, and reflect.</h2>
            <p>Explore structured education, practical tools, and a community—plus optional bot subscriptions with details to review before you decide.</p>
          </div>
          <div className="features-grid">
            {features.map((feature, index) => (
              <article className="feature-card landing-reveal" key={index}>
                <div className="feature-icon"><Icon name={feature.icon} size={24} /></div>
                <h3>{feature.title}</h3>
                <p>{feature.detail}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="landing-learning landing-reveal" id="learning">
        <div className="landing-container">
          <div className="landing-section-heading">
            <span className="eyebrow dark-eyebrow">A CLEARER PATH FORWARD</span>
            <h2>Small steps. Stronger foundations.</h2>
            <p>Trading knowledge grows with time, thoughtful practice, and honest reflection.</p>
          </div>
          <div className="learning-paths">
            {learningPaths.map((path) => (
              <article className="learning-card landing-reveal" key={path.number}>
                <div className="learning-card-top"><span className="learning-card-icon"><Icon name={path.icon} size={19} /></span><span>{path.number}</span></div>
                <h3>{path.title}</h3>
                <p>{path.detail}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="landing-faq landing-reveal">
        <div className="landing-container">
          <div className="landing-section-heading">
            <span className="eyebrow dark-eyebrow">QUESTIONS & ANSWERS</span>
            <h2>Everything you need to know.</h2>
            <p>Can't find the answer you're looking for? Reach out to our support team.</p>
          </div>
          <div className="faq-list">
            {faqs.map((faq, index) => (
              <div className={`faq-item ${openFaqIndex === index ? 'open' : ''}`} key={index}>
                <button
                  className="faq-question"
                  onClick={() => toggleFaq(index)}
                  aria-expanded={openFaqIndex === index}
                  aria-controls={`landing-faq-answer-${index}`}
                >
                  <span>{faq.question}</span>
                  <Icon name="chevron" size={16} />
                </button>
                <div className="faq-answer" id={`landing-faq-answer-${index}`} hidden={openFaqIndex !== index}>
                  <p>{faq.answer}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="landing-cta landing-reveal">
        <div className="landing-container landing-cta-inner">
          <div><span className="eyebrow">YOUR JOURNEY STARTS HERE</span><h2>There’s always more to learn.</h2></div>
          <button className="primary-button" onClick={continueToDashboard}>{account ? "Open your dashboard" : "Create your account"} <Icon name="arrow" size={16} /></button>
        </div>
      </section>

      {(socialLinks.length > 0 || socialLinksError) && <section className="landing-social landing-reveal" aria-labelledby="landing-social-title">
        <div className="landing-container landing-social-inner">
          <div className="landing-social-copy">
            <span className="eyebrow dark-eyebrow">STAY CONNECTED</span>
            <h2 id="landing-social-title">Find us on social media.</h2>
            <p>Join the community, follow our latest videos, or send us a message.</p>
          </div>
          {socialLinksError ? (
            <p className="landing-social-unavailable" role="status">{socialLinksError}</p>
          ) : (
            <div className="landing-social-links">
              {socialLinks.map((link) => {
                const social = socialPresentation[link.platform];
                return (
                  <a
                    className="landing-social-link"
                    href={link.url}
                    key={social.name}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Open AmazonFX on ${social.name} in a new tab`}
                  >
                    <span className="landing-social-icon"><Icon name={social.icon} size={19} /></span>
                    <span className="landing-social-label"><strong>{social.name}</strong><small>{social.detail}</small></span>
                    <Icon name="external" size={16} />
                  </a>
                );
              })}
            </div>
          )}
        </div>
      </section>}

      <footer className="landing-footer">
        <div className="landing-container landing-footer-inner">
          <a href="/" className="landing-footer-brand"><BrandMark /></a>
          <span>AmazonFX · Learn. Practice. Analyze. Improve.</span>
          <span>Education first. Trading involves substantial risk.</span>
          <a href="/admin" className="landing-footer-admin">Admin</a>
        </div>
      </footer>
      {authOpen && <AuthDialog
        onClose={() => setAuthOpen(false)}
        onAuthenticated={(authenticated) => navigate(authenticated.role === "admin" ? "/admin" : "/dashboard")}
      />}
    </main>
  );
}
