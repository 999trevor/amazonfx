import { useEffect, useMemo, useState } from "react";
import { API_URL } from "../../lib/api";
import { openPaystackInline } from "../../lib/paystack-inline";
import { getAuthHeaders } from "../../lib/auth-utils";
import { downloadBotPackage } from "../../lib/bot-download";
import { Icon } from "../ui/icon";

type Bot = {
  slug: string;
  name: string;
  description: string;
  monthly_price: number | string;
  currency: string;
  platform_compatibility: string;
  setup_information: string;
  specifications: string;
  test_type: "not_provided" | "backtest" | "demo_forward_test" | "live_verified";
  test_period: string;
  test_methodology: string;
  test_data_source: string;
  cost_assumptions: string;
  risk_disclosure: string;
  demo_video_url: string | null;
  demo_video_file_available: boolean;
  demo_videos: BotDemoVideo[];
  performance_report_url: string | null;
  package_available: boolean;
  package_file_name: string | null;
  purchase_available: boolean;
  is_subscribed: boolean;
  subscription_ends_at: string | null;
};

type BotDemoVideo = {
  id: number;
  title: string;
  description: string;
  video_url: string;
};

type PlatformCategory = "android" | "pc" | "unconfirmed";

const platformCategories: {
  value: PlatformCategory;
  title: string;
  description: string;
  image: string;
  imageAlt: string;
}[] = [
  {
    value: "android",
    title: "Android phone",
    description: "Systems and tools made for Android devices.",
    image: "/images/bots/android-phone.svg",
    imageAlt: "Illustration of a phone displaying a trading chart",
  },
  {
    value: "pc",
    title: "PC & laptop",
    description: "Desktop trading systems for your computer setup.",
    image: "/images/bots/pc-trading.svg",
    imageAlt: "Illustration of a desktop trading dashboard",
  },
];

const artwork: Record<string, string> = {
  "ema-scalper": "/images/bots/ema-scalper.svg",
  "gradle-ai": "/images/bots/gradle-ai.svg",
};

function getPlatformCategory(bot: Bot): PlatformCategory {
  if (bot.package_file_name?.toLowerCase().endsWith(".apk")) return "android";
  const compatibility = bot.platform_compatibility.trim();
  if (!compatibility || /to be confirmed|not provided|pending/i.test(compatibility)) {
    return "unconfirmed";
  }
  if (/\b(android|mobile|phone|smartphone)\b/i.test(compatibility)) return "android";
  if (/\b(pc|desktop|laptop|windows|macos|linux|mt[45]|metatrader|ctrader)\b/i.test(compatibility)) {
    return "pc";
  }
  return "unconfirmed";
}

function getBotArtwork(bot: Bot): { src: string; alt: string } | null {
  const productArtwork = artwork[bot.slug.toLowerCase()];
  if (productArtwork) return { src: productArtwork, alt: `${bot.name} trading system artwork` };

  const platform = getPlatformCategory(bot);
  if (platform === "android") {
    return { src: "/images/bots/android-phone.svg", alt: "Android phone with a trading chart" };
  }
  if (platform === "pc") {
    return { src: "/images/bots/pc-trading.svg", alt: "Desktop trading platform illustration" };
  }
  return null;
}

function isAndroidPackage(bot: Bot) {
  return bot.package_file_name?.toLowerCase().endsWith(".apk") ?? false;
}

function formatPrice(price: number | string, currency: string) {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(Number(price));
}

function getSpecifications(value: string) {
  return value.split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
}

function getTestTypeLabel(value: Bot["test_type"]) {
  if (value === "backtest") return "Backtest";
  if (value === "demo_forward_test") return "Demo forward test";
  if (value === "live_verified") return "Live records reviewed by admin";
  return "No test evidence published";
}

function getDemoVideoEmbedUrl(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return null;

    if (["youtube.com", "www.youtube.com", "m.youtube.com"].includes(url.hostname)) {
      const videoId = url.pathname === "/watch"
        ? url.searchParams.get("v")
        : url.pathname.match(/^\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{11})$/)?.[1];
      return videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId)
        ? `https://www.youtube-nocookie.com/embed/${videoId}`
        : null;
    }

    if (["youtu.be", "www.youtu.be"].includes(url.hostname)) {
      const videoId = url.pathname.slice(1).split("/")[0];
      return /^[A-Za-z0-9_-]{11}$/.test(videoId)
        ? `https://www.youtube-nocookie.com/embed/${videoId}`
        : null;
    }

    if (["vimeo.com", "www.vimeo.com"].includes(url.hostname)) {
      const videoId = url.pathname.match(/^\/(\d+)\/?$/)?.[1];
      return videoId ? `https://player.vimeo.com/video/${videoId}` : null;
    }
  } catch {
    return null;
  }
  return null;
}

const demoSetupSteps = [
  {
    title: "Check platform and broker requirements",
    description: "Confirm the supported trading platform, broker, account type, and any prerequisites before installing.",
  },
  {
    title: "Create a demo trading account",
    description: "Use your broker's demo environment and confirm the platform is connected to its demo server, not a live account.",
  },
  {
    title: "Get the verified bot package",
    description: "Download only from this storefront when access is available. If no verified package or instructions are provided, ask the administrator before proceeding.",
  },
  {
    title: "Install and review settings",
    description: "Follow the bot-specific instructions below. Review every setting and use the smallest available position size and conservative risk limits.",
  },
  {
    title: "Run and monitor on demo",
    description: "Keep the account on demo, monitor activity, and stop the bot if behavior or risk is unexpected. Never use borrowed or essential funds.",
  },
  {
    title: "Review results before deciding next steps",
    description: "Allow enough time to assess drawdown, fees, spread, and slippage. Demo results do not guarantee live performance or future returns.",
  },
];

function BotDemoSetupGuide({ bot }: { bot: Pick<Bot, "slug" | "setup_information" | "demo_video_url" | "demo_video_file_available"> }) {
  const storageKey = `amazonfx:bot-demo-checklist:${bot.slug}`;
  const [completedSteps, setCompletedSteps] = useState<boolean[]>(() => demoSetupSteps.map(() => false));
  const [ready, setReady] = useState(false);
  const [storageNotice, setStorageNotice] = useState("");
  const [videoError, setVideoError] = useState(false);

  useEffect(() => {
    setVideoError(false);
    let saved: string | null;
    try {
      saved = window.localStorage.getItem(storageKey);
    } catch {
      setCompletedSteps(demoSetupSteps.map(() => false));
      setStorageNotice("Browser storage is unavailable; checklist progress will not be saved.");
      setReady(true);
      return;
    }

    if (!saved) {
      setCompletedSteps(demoSetupSteps.map(() => false));
      setReady(true);
      return;
    }

    try {
      const parsed: unknown = JSON.parse(saved);
      if (!Array.isArray(parsed) || parsed.some((step) => typeof step !== "boolean")) {
        setStorageNotice("Saved checklist progress has an invalid format; this checklist was reset.");
        setCompletedSteps(demoSetupSteps.map(() => false));
      } else {
        setCompletedSteps(demoSetupSteps.map((_, index) => parsed[index] === true));
      }
    } catch {
      setStorageNotice("Saved checklist progress could not be read; this checklist was reset.");
      setCompletedSteps(demoSetupSteps.map(() => false));
    }
    setReady(true);
  }, [storageKey]);

  function updateProgress(next: boolean[]) {
    setCompletedSteps(next);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
      setStorageNotice("");
    } catch {
      setStorageNotice("Browser storage is unavailable; progress will only last for this visit.");
    }
  }

  const completedCount = completedSteps.filter(Boolean).length;
  const hasSetupInstructions = bot.setup_information.trim() && !/being prepared|to be confirmed/i.test(bot.setup_information);
  const demoVideoEmbedUrl = bot.demo_video_url ? getDemoVideoEmbedUrl(bot.demo_video_url) : null;
  const hasDemoVideo = bot.demo_video_file_available || Boolean(demoVideoEmbedUrl);

  return (
    <details className="bot-demo-guide">
      <summary className="bot-demo-guide-heading">
        <div>
          <span className="eyebrow dark-eyebrow">BEFORE USING REAL FUNDS</span>
          <h3 id="bot-demo-guide-heading">Demo mode & setup guide</h3>
          <p>Work through these steps on a broker demo account before considering any live use.</p>
        </div>
        <span className="bot-demo-progress-count">{ready ? `${completedCount}/${demoSetupSteps.length}` : "…"}</span>
      </summary>
      <div className="bot-demo-guide-content">
        <div className="bot-demo-progress">
          <progress value={completedCount} max={demoSetupSteps.length} aria-label={`${completedCount} of ${demoSetupSteps.length} demo setup steps complete`} />
          <span>{completedCount} of {demoSetupSteps.length} steps complete</span>
        </div>
        {hasDemoVideo && (
          <div className="bot-demo-video">
            <strong>Watch the setup video</strong>
            <div className="bot-demo-video-frame">
              {bot.demo_video_file_available ? (
                <video
                  src={`${API_URL}/api/bots/${encodeURIComponent(bot.slug)}/demo-video`}
                  title={`${bot.slug} demo setup video`}
                  controls
                  playsInline
                  preload="metadata"
                  crossOrigin="use-credentials"
                  onError={() => setVideoError(true)}
                />
              ) : (
                <iframe
                  src={demoVideoEmbedUrl ?? undefined}
                  title={`${bot.slug} demo setup video`}
                  loading="lazy"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                />
              )}
            </div>
            {videoError && <p className="bot-demo-video-error" role="alert">This video could not be loaded. Please contact an administrator.</p>}
          </div>
        )}
        <div className="bot-demo-instructions">
          <strong>Bot-specific setup instructions</strong>
          <p>{hasSetupInstructions
            ? bot.setup_information
            : "The administrator has not added bot-specific installation instructions yet. Ask for the verified platform requirements before installing."}</p>
        </div>
        {!ready ? (
          <p className="bot-demo-storage-note" role="status">Loading saved checklist progress…</p>
        ) : (
          <ol className="bot-demo-checklist">
            {demoSetupSteps.map((step, index) => (
              <li className={completedSteps[index] ? "complete" : ""} key={step.title}>
                <label>
                  <input
                    type="checkbox"
                    checked={completedSteps[index]}
                    onChange={(event) => {
                      const next = [...completedSteps];
                      next[index] = event.target.checked;
                      updateProgress(next);
                    }}
                  />
                  <span className="bot-demo-step-copy"><strong>{step.title}</strong><span>{step.description}</span></span>
                </label>
              </li>
            ))}
          </ol>
        )}
        <div className="bot-demo-guide-footer">
          <span className="bot-demo-storage-note" role={storageNotice ? "status" : undefined}>{storageNotice || "Your checklist progress is saved on this device."}</span>
          {ready && completedCount > 0 && (
            <button type="button" onClick={() => updateProgress(demoSetupSteps.map(() => false))}>Reset checklist</button>
          )}
        </div>
        <p className="bot-demo-disclaimer">This guide does not activate or run the bot. Trading involves substantial risk; demo testing cannot guarantee live results.</p>
      </div>
    </details>
  );
}

function BotWalkthroughVideos({ videos }: { videos: BotDemoVideo[] }) {
  const [selectedVideoId, setSelectedVideoId] = useState<number | null>(null);
  const playableVideos = videos.flatMap((video) => {
    const embedUrl = getDemoVideoEmbedUrl(video.video_url);
    return embedUrl ? [{ ...video, embedUrl }] : [];
  });
  const selectedVideo = playableVideos.find((video) => video.id === selectedVideoId) ?? playableVideos[0];

  useEffect(() => {
    setSelectedVideoId(null);
  }, [videos]);

  if (!selectedVideo) return null;

  return (
    <section className="bot-walkthrough-videos" aria-labelledby="bot-walkthrough-videos-heading">
      <div className="bot-walkthrough-videos-heading">
        <span className="eyebrow dark-eyebrow">BOT WALKTHROUGHS</span>
        <h3 id="bot-walkthrough-videos-heading">See how this bot works</h3>
        <p>Play feature walkthroughs here without leaving the storefront.</p>
      </div>
      <div className="bot-walkthrough-player">
        <div className="bot-demo-video-frame">
          <iframe
            src={selectedVideo.embedUrl}
            title={selectedVideo.title}
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          />
        </div>
        <div className="bot-walkthrough-current">
          <strong>{selectedVideo.title}</strong>
          {selectedVideo.description && <p>{selectedVideo.description}</p>}
        </div>
      </div>
      {playableVideos.length > 1 && (
        <div className="bot-walkthrough-list" role="group" aria-label="Choose a bot walkthrough video">
          {playableVideos.map((video) => (
            <button
              type="button"
              key={video.id}
              className={video.id === selectedVideo.id ? "selected" : ""}
              aria-pressed={video.id === selectedVideo.id}
              onClick={() => setSelectedVideoId(video.id)}
            >
              <strong>{video.title}</strong>
              {video.description && <span>{video.description}</span>}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

export function BotsStorefront() {
  const [bots, setBots] = useState<Bot[]>([]);
  const [selectedBot, setSelectedBot] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "available" | "owned">("all");
  const [selectedPlatform, setSelectedPlatform] = useState<PlatformCategory | "all">("all");
  const [loading, setLoading] = useState(true);
  const [checkoutSlug, setCheckoutSlug] = useState<string | null>(null);
  const [downloadSlug, setDownloadSlug] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [paystackConfigured, setPaystackConfigured] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function loadBots() {
      try {
        const response = await fetch(`${API_URL}/api/bots`, {
          credentials: "include",
          headers: getAuthHeaders(),
          signal: controller.signal,
        });
        const result = await response.json() as { bots?: Bot[]; paystack_configured?: boolean; error?: string };
        if (!response.ok) throw new Error(result.error ?? "Could not load bot listings.");
        setBots(result.bots ?? []);
        setPaystackConfigured(Boolean(result.paystack_configured));
      } catch (loadError) {
        if (!(loadError instanceof DOMException && loadError.name === "AbortError")) {
          setError(loadError instanceof Error ? loadError.message : "Could not load bot listings.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadBots();
    return () => controller.abort();
  }, []);

  const matchingBots = useMemo(() => bots.filter((bot) => {
    const matchesSearch = `${bot.name} ${bot.description} ${bot.platform_compatibility} ${bot.specifications}`.toLowerCase().includes(search.toLowerCase());
    const matchesFilter = filter === "all" || (filter === "available" ? bot.purchase_available : bot.is_subscribed);
    return matchesSearch && matchesFilter;
  }), [bots, filter, search]);
  const visibleBots = useMemo(() => matchingBots.filter((bot) => (
    selectedPlatform === "all" || getPlatformCategory(bot) === selectedPlatform
  )), [matchingBots, selectedPlatform]);
  const groupedBots = useMemo(() => platformCategories
    .filter((category) => selectedPlatform === "all" || category.value === selectedPlatform)
    .map((category) => ({
      category,
      bots: visibleBots.filter((bot) => getPlatformCategory(bot) === category.value),
    })), [selectedPlatform, visibleBots]);
  const unconfirmedBots = selectedPlatform === "all"
    ? visibleBots.filter((bot) => getPlatformCategory(bot) === "unconfirmed")
    : [];
  const unconfirmedCount = matchingBots.filter((bot) => getPlatformCategory(bot) === "unconfirmed").length;
  const selected = visibleBots.find((bot) => bot.slug === selectedBot);

  async function purchase(bot: Bot) {
    setCheckoutSlug(bot.slug);
    setError("");
    try {
      const response = await fetch(`${API_URL}/api/bots/${encodeURIComponent(bot.slug)}/checkout`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      });
      const result = await response.json() as { access_code?: string; error?: string };
      if (!response.ok || !result.access_code) throw new Error(result.error ?? "Could not start checkout.");
      await openPaystackInline(result.access_code);
    } catch (checkoutError) {
      setError(checkoutError instanceof Error ? checkoutError.message : "Could not start checkout.");
      setCheckoutSlug(null);
    }
  }

  async function download(bot: Bot) {
    setDownloadSlug(bot.slug);
    setError("");
    try {
      await downloadBotPackage(bot.slug, bot.package_file_name ?? `${bot.slug}-package`);
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : "Could not download the bot package.");
    } finally {
      setDownloadSlug(null);
    }
  }

  function renderBotCard(bot: Bot, index: number) {
    const features = getSpecifications(bot.specifications);
    const botArtwork = getBotArtwork(bot);
    const androidPackage = isAndroidPackage(bot);
    const isBusy = checkoutSlug === bot.slug;
    const isSelected = selected?.slug === bot.slug;
    return (
      <article className={`bot-product-card bot-${index % 2 === 0 ? "mint" : "gold"}`} key={bot.slug}>
        <div className="bot-card-art">
          {botArtwork
            ? <img src={botArtwork.src} alt={botArtwork.alt} loading="lazy" />
            : <div className="bot-generated-art" aria-hidden="true"><span>{bot.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase()}</span></div>}
          <span className={`bot-card-pill${bot.is_subscribed ? " active" : ""}`}>{bot.is_subscribed ? "SUBSCRIBED" : bot.package_available ? androidPackage ? "ANDROID APK READY" : "PACKAGE READY" : "COMING SOON"}</span>
          <span className="bot-card-icon"><Icon name="bot" size={18} /></span>
        </div>
        <div className="bot-product-copy">
          <div className="bot-product-label"><span>AMAZONFX SYSTEMS</span><span className="bot-renewal-label">{androidPackage ? "Android APK · Monthly access" : "Monthly access"}</span></div>
          <h3>{bot.name}</h3>
          <p>{bot.description}</p>
          <div className="bot-feature-preview">
            {(features.length ? features.slice(0, 3) : ["Verified specifications coming soon"]).map((feature) => (
              <span key={feature}><Icon name="check" size={13} />{feature}</span>
            ))}
          </div>
          <div className="bot-evidence-summary">
            <Icon name="chart" size={13} />
            <span>{getTestTypeLabel(bot.test_type)}{bot.test_type !== "not_provided" ? ` · ${bot.test_period}` : ""}</span>
          </div>
          <div className="bot-card-bottom">
            <div className="bot-price"><strong>{formatPrice(bot.monthly_price, bot.currency)}</strong><span>/ month</span></div>
            <div className="bot-card-actions">
              <button className="bot-details-button" type="button" onClick={() => setSelectedBot(isSelected ? null : bot.slug)} aria-expanded={isSelected}>
                {isSelected ? "Hide details" : "Specifications"} <Icon name="chevron" size={14} />
              </button>
              {bot.is_subscribed && (
                <button
                  className="bot-download-button"
                  type="button"
                  disabled={downloadSlug === bot.slug}
                  onClick={() => void download(bot)}
                >
                  <Icon name="download" size={14} /> {downloadSlug === bot.slug ? "Preparing…" : androidPackage ? "Download APK" : "Download package"}
                </button>
              )}
              <button
                className="bot-buy-button"
                type="button"
                disabled={!bot.purchase_available || isBusy}
                onClick={() => void purchase(bot)}
              >
                {isBusy ? "Preparing…" : bot.is_subscribed ? "Renew monthly" : bot.purchase_available ? "Get access" : "Not available yet"}
              </button>
            </div>
          </div>
          {bot.is_subscribed && bot.subscription_ends_at && <p className="bot-expiry">Access through {new Date(bot.subscription_ends_at).toLocaleDateString()}</p>}
        </div>
      </article>
    );
  }

  return (
    <section className="bots-storefront">
      <header className="bots-hero">
        <div className="bots-hero-copy">
          <span className="eyebrow dark-eyebrow">AMAZONFX AUTOMATION</span>
          <h1>Precision tools.<br /><span>Your process, in control.</span></h1>
          <p>Discover our automated trading systems, compare their verified specifications, and manage your access in one place.</p>
          <div className="bots-hero-points">
            <span><Icon name="shield" size={15} /> Manual monthly renewals</span>
            <span><Icon name="download" size={15} /> Secure member downloads</span>
          </div>
        </div>
        <div className="bots-hero-art" aria-hidden="true">
          <span className="bots-hero-ring bots-hero-ring-one" />
          <span className="bots-hero-ring bots-hero-ring-two" />
          <span className="bots-hero-core"><Icon name="bot" size={39} /></span>
          <span className="bots-hero-chip bots-hero-chip-one">AUTOMATION SYSTEMS</span>
          <span className="bots-hero-chip bots-hero-chip-two">BUILT FOR YOUR SETUP</span>
        </div>
      </header>

      <div className="bots-store-status" role="status">
        <span className={`bots-status-dot${paystackConfigured ? " ready" : ""}`} />
        <div>
          <strong>{paystackConfigured ? "Manual monthly access" : "Purchases opening soon"}</strong>
          <span>{paystackConfigured
            ? bots.some((bot) => bot.purchase_available)
              ? "Pay securely with Paystack. Renew each month to keep your download access active."
              : "Paystack is configured, but a package must be uploaded and reviewed before purchase can open."
            : "USD checkout is not configured yet. Admins can prepare listings and upload the verified bot packages."}</span>
        </div>
      </div>

      <div className="bots-catalog-toolbar">
        <div><span className="eyebrow dark-eyebrow">THE COLLECTION</span><h2>Explore systems</h2></div>
        <label className="bots-search"><Icon name="search" size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search bots and specs" aria-label="Search bots and specifications" /></label>
      </div>
      <div className="bots-filter-row" role="group" aria-label="Filter bot listings">
        {([
          ["all", "All systems"],
          ["available", "Ready to purchase"],
          ["owned", "My subscriptions"],
        ] as const).map(([value, label]) => (
          <button key={value} type="button" className={filter === value ? "selected" : ""} onClick={() => setFilter(value)} aria-pressed={filter === value}>{label}</button>
        ))}
        <span className="bots-result-count">{visibleBots.length} {visibleBots.length === 1 ? "system" : "systems"}</span>
      </div>

      <section className="bot-platform-section" aria-labelledby="bot-platform-heading">
        <div className="bot-platform-heading">
          <div><span className="eyebrow dark-eyebrow">BROWSE BY DEVICE</span><h2 id="bot-platform-heading">Choose your platform</h2></div>
          <button type="button" className="bot-platform-reset" onClick={() => setSelectedPlatform("all")} aria-pressed={selectedPlatform === "all"}>All platforms</button>
        </div>
        <div className="bot-platform-grid">
          {platformCategories.map((category) => {
            const count = matchingBots.filter((bot) => getPlatformCategory(bot) === category.value).length;
            const isSelected = selectedPlatform === category.value;
            return (
              <button
                className={`bot-platform-card${isSelected ? " selected" : ""}`}
                key={category.value}
                type="button"
                onClick={() => setSelectedPlatform(isSelected ? "all" : category.value)}
                aria-pressed={isSelected}
              >
                <img className="bot-platform-image" src={category.image} alt={category.imageAlt} />
                <span className="bot-platform-card-copy">
                  <span className="bot-platform-card-title">{category.title}<Icon name="arrow" size={15} /></span>
                  <span className="bot-platform-card-description">{category.description}</span>
                  <span className="bot-platform-count">{count} {count === 1 ? "system" : "systems"}</span>
                </span>
              </button>
            );
          })}
        </div>
        {unconfirmedCount > 0 && (
          <p className="bot-platform-note">
            {unconfirmedCount} {unconfirmedCount === 1 ? "listing has" : "listings have"} platform compatibility awaiting confirmation.
          </p>
        )}
      </section>

      {error && <p className="admin-message error" role="alert">{error}</p>}
      {loading && <div className="bots-loading" role="status">Loading the bot collection…</div>}
      {!loading && !error && !visibleBots.length && <div className="bots-empty-state"><Icon name="search" size={20} /><strong>No systems match this view</strong><span>Try a different search or filter.</span></div>}

      <div className="bot-category-groups">
        {groupedBots.map(({ category, bots: categoryBots }) => categoryBots.length > 0 && (
          <section className="bot-category-group" key={category.value} aria-labelledby={`bot-group-${category.value}`}>
            <header className="bot-category-group-heading">
              <div>
                <span className="eyebrow dark-eyebrow">BROWSE {category.title.toUpperCase()}</span>
                <h2 id={`bot-group-${category.value}`}>{category.title} systems</h2>
                <p>{category.description}</p>
              </div>
              <span className="bot-category-group-count">{categoryBots.length} {categoryBots.length === 1 ? "system" : "systems"}</span>
            </header>
            <div className="bots-grid">{categoryBots.map(renderBotCard)}</div>
          </section>
        ))}
        {unconfirmedBots.length > 0 && (
          <section className="bot-category-group bot-unconfirmed-group" aria-labelledby="bot-group-unconfirmed">
            <header className="bot-category-group-heading">
              <div>
                <span className="eyebrow dark-eyebrow">DETAILS PENDING</span>
                <h2 id="bot-group-unconfirmed">Platform not confirmed</h2>
                <p>These listings stay separate until their administrator confirms device compatibility.</p>
              </div>
              <span className="bot-category-group-count">{unconfirmedBots.length} {unconfirmedBots.length === 1 ? "system" : "systems"}</span>
            </header>
            <div className="bots-grid">{unconfirmedBots.map(renderBotCard)}</div>
          </section>
        )}
      </div>

      {selected && (
        <section className="bot-details-panel" aria-live="polite">
          <div className="bot-details-heading">
            <div><span className="eyebrow dark-eyebrow">SYSTEM SPECIFICATIONS</span><h2>{selected.name}</h2></div>
            <button type="button" className="bot-details-close" onClick={() => setSelectedBot(null)} aria-label="Close bot specifications"><Icon name="close" size={17} /></button>
          </div>
          <p className="bot-details-description">{selected.description}</p>
          {isAndroidPackage(selected) && (
            <p className="bot-apk-note" role="note">
              Android APK download is included with active access. Only install software from a publisher you trust; AmazonFX does not independently scan or verify uploaded APKs.
            </p>
          )}
          <BotDemoSetupGuide bot={selected} />
          <BotWalkthroughVideos videos={selected.demo_videos ?? []} />
          <details className="bot-technical-details">
            <summary>Compatibility & full specifications</summary>
            <div className="bot-technical-content">
              <div className="bot-details-facts">
                <div><span>Price and renewal</span><strong>{formatPrice(selected.monthly_price, selected.currency)} / month, manual renewal</strong></div>
                <div><span>Platform compatibility</span><strong>{selected.platform_compatibility}</strong></div>
                <div><span>Installation and delivery</span><strong>{selected.setup_information}</strong></div>
              </div>
              <ul className="bot-full-specs">
                {getSpecifications(selected.specifications).map((spec) => <li key={spec}><Icon name="check" size={14} />{spec}</li>)}
                {!selected.specifications.trim() && <li>Verified technical specifications have not been added yet.</li>}
              </ul>
            </div>
          </details>
          <details className="bot-performance-panel">
            <summary className="bot-performance-heading"><Icon name="chart" size={17} /><div><h3>Performance evidence & methodology</h3><span>{getTestTypeLabel(selected.test_type)}</span></div></summary>
            <div className="bot-performance-content">
            {selected.test_type === "not_provided" ? (
              <p>No performance test evidence has been published for this bot. Ask the administrator for supporting information before purchasing.</p>
            ) : (
              <>
                <dl>
                  <div><dt>Test period</dt><dd>{selected.test_period}</dd></div>
                  <div><dt>Data source / broker</dt><dd>{selected.test_data_source}</dd></div>
                  <div><dt>Costs and assumptions</dt><dd>{selected.cost_assumptions}</dd></div>
                </dl>
                <div className="bot-performance-method"><strong>Methodology</strong><p>{selected.test_methodology || "No detailed methodology has been supplied."}</p></div>
                {selected.performance_report_url && <a className="bot-report-link" href={selected.performance_report_url} target="_blank" rel="noreferrer"><Icon name="external" size={14} /> View supporting report</a>}
              </>
            )}
            </div>
          </details>
          <div className="bot-details-notice"><Icon name="shield" size={17} /><p>{selected.risk_disclosure || "Automated trading involves substantial risk and can lose money."} Admin-published testing details are not an independent audit or a guarantee of future performance. Test on a demo account and review platform requirements before using real funds.</p></div>
        </section>
      )}

      <p className="bots-disclaimer">Subscriptions are manually renewed monthly; a completed payment grants one month of download access. An Expert Advisor file does not run on the MT5 phone app; use only the verified platform/setup instructions provided by the administrator. Trading involves substantial risk.</p>
    </section>
  );
}
