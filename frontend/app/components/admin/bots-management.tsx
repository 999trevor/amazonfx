import { useEffect, useState, type FormEvent } from "react";
import { API_URL } from "../../lib/api";
import { getAuthHeaders } from "../../lib/auth-utils";
import { authenticatedFetch as fetch } from "../../lib/auth-utils";

type Bot = {
  id: number;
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
  demo_video_file_name: string | null;
  performance_report_url: string | null;
  listing_status: "published" | "hidden";
  package_file_name: string | null;
};

type BotForm = Omit<Bot, "id" | "slug" | "monthly_price" | "currency" | "package_file_name" | "demo_video_url" | "demo_video_file_name" | "performance_report_url"> & {
  monthly_price: string;
  demo_video_url: string;
  performance_report_url: string;
};

type BotDemoVideo = {
  id: number;
  title: string;
  description: string;
  video_url: string;
  position: number;
};

type VideoDraft = Pick<BotDemoVideo, "title" | "description" | "video_url">;

const EMPTY_FORM: BotForm = {
  name: "",
  description: "",
  monthly_price: "0",
  platform_compatibility: "MT5 compatibility to be confirmed",
  setup_information: "Setup instructions to be confirmed.",
  specifications: "Specifications pending administrator review.",
  test_type: "not_provided",
  test_period: "Not provided",
  test_methodology: "",
  test_data_source: "Not provided",
  cost_assumptions: "Not provided",
  risk_disclosure: "",
  demo_video_url: "",
  performance_report_url: "",
  listing_status: "hidden",
};
const MAX_DEMO_VIDEO_BYTES = 100 * 1024 * 1024;
const EMPTY_VIDEO_DRAFT: VideoDraft = { title: "", description: "", video_url: "" };

function BotDemoVideoSetEditor({ botId }: { botId: number }) {
  const [videos, setVideos] = useState<BotDemoVideo[]>([]);
  const [draft, setDraft] = useState<VideoDraft>(EMPTY_VIDEO_DRAFT);
  const [editingVideoId, setEditingVideoId] = useState<number | null>(null);
  const [editingDraft, setEditingDraft] = useState<VideoDraft>(EMPTY_VIDEO_DRAFT);
  const [loadingVideos, setLoadingVideos] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadVideos(signal?: AbortSignal) {
    try {
      const response = await fetch(`${API_URL}/api/admin/bots/${botId}/videos`, {
        credentials: "include",
        headers: getAuthHeaders(),
        signal,
      });
      const result = await response.json() as { videos?: BotDemoVideo[]; error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not load walkthrough videos.");
      setVideos(result.videos ?? []);
      setError("");
    } catch (loadError) {
      if (!(loadError instanceof DOMException && loadError.name === "AbortError")) {
        setError(loadError instanceof Error ? loadError.message : "Could not load walkthrough videos.");
      }
    } finally {
      if (!signal?.aborted) setLoadingVideos(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    void loadVideos(controller.signal);
    return () => controller.abort();
  }, [botId]);

  async function saveVideo(videoId?: number) {
    const currentDraft = videoId ? editingDraft : draft;
    if (currentDraft.title.trim().length < 2 || !currentDraft.video_url.trim()) {
      setError("Enter a title and a YouTube or Vimeo video link.");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(
        `${API_URL}/api/admin/bots/${botId}/videos${videoId ? `/${videoId}` : ""}`,
        {
          method: videoId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json", ...getAuthHeaders() },
          credentials: "include",
          body: JSON.stringify({
            title: currentDraft.title.trim(),
            description: currentDraft.description.trim(),
            video_url: currentDraft.video_url.trim(),
          }),
        },
      );
      const result = await response.json() as { video?: BotDemoVideo; error?: string };
      if (!response.ok || !result.video) throw new Error(result.error ?? "Could not save this walkthrough video.");
      setVideos((current) => videoId
        ? current.map((video) => video.id === videoId ? result.video! : video)
        : [...current, result.video!]);
      if (videoId) {
        setEditingVideoId(null);
        setNotice("Walkthrough video updated.");
      } else {
        setDraft(EMPTY_VIDEO_DRAFT);
        setNotice("Walkthrough video added.");
      }
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save this walkthrough video.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteVideo(videoId: number) {
    if (!window.confirm("Remove this walkthrough video from the bot?")) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`${API_URL}/api/admin/bots/${botId}/videos/${videoId}`, {
        method: "DELETE",
        credentials: "include",
        headers: getAuthHeaders(),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not remove this walkthrough video.");
      setVideos((current) => current.filter((video) => video.id !== videoId));
      setNotice("Walkthrough video removed.");
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Could not remove this walkthrough video.");
    } finally {
      setSaving(false);
    }
  }

  function videoFields(value: VideoDraft, onChange: (field: keyof VideoDraft, next: string) => void) {
    return (
      <>
        <label>Video title<input value={value.title} maxLength={120} onChange={(event) => onChange("title", event.target.value)} /></label>
        <label>Video URL (YouTube or Vimeo)<input type="url" value={value.video_url} maxLength={1000} placeholder="https://youtu.be/…" onChange={(event) => onChange("video_url", event.target.value)} /></label>
        <label className="wide">What this video covers<textarea value={value.description} maxLength={1000} rows={2} placeholder="Explain what bot behavior or feature viewers will see." onChange={(event) => onChange("description", event.target.value)} /></label>
      </>
    );
  }

  return (
    <fieldset className="bots-performance-fields">
      <legend>In-page bot walkthrough videos</legend>
      <p>Add YouTube or Vimeo links with descriptions. Members can play each video in the storefront without leaving the bot details.</p>
      {error && <p className="admin-message error" role="alert">{error}</p>}
      {notice && <p className="admin-message success" role="status">{notice}</p>}
      {loadingVideos ? <p>Loading walkthrough videos…</p> : videos.map((video) => (
        <div className="bots-admin-fields" key={video.id}>
          {editingVideoId === video.id
            ? videoFields(editingDraft, (field, value) => setEditingDraft((current) => ({ ...current, [field]: value })))
            : <div className="wide">
              <strong>{video.title}</strong>
              <p>{video.description || "No description added."}</p>
            </div>}
          {editingVideoId === video.id ? (
            <div className="wide" style={{ display: "flex", gap: 8 }}>
              <button className="primary-button" type="button" disabled={saving} onClick={() => void saveVideo(video.id)}>Save video</button>
              <button type="button" disabled={saving} onClick={() => setEditingVideoId(null)}>Cancel</button>
            </div>
          ) : (
            <div className="wide" style={{ display: "flex", gap: 8 }}>
              <button type="button" disabled={saving} onClick={() => {
                setEditingVideoId(video.id);
                setEditingDraft({ title: video.title, description: video.description, video_url: video.video_url });
              }}>Edit video</button>
              <button type="button" disabled={saving} onClick={() => void deleteVideo(video.id)}>Remove video</button>
            </div>
          )}
        </div>
      ))}
      <div className="bots-admin-fields" style={{ marginTop: 16 }}>
        {videoFields(draft, (field, value) => setDraft((current) => ({ ...current, [field]: value })))}
        <div className="wide">
          <button className="primary-button" type="button" disabled={saving} onClick={() => void saveVideo()}>
            {saving ? "Saving…" : "Add walkthrough video"}
          </button>
        </div>
      </div>
    </fieldset>
  );
}

function toForm(bot: Bot): BotForm {
  return {
    name: bot.name,
    description: bot.description,
    monthly_price: String(bot.monthly_price),
    platform_compatibility: bot.platform_compatibility,
    setup_information: bot.setup_information,
    specifications: bot.specifications || "Specifications pending administrator review.",
    test_type: bot.test_type,
    test_period: bot.test_period,
    test_methodology: bot.test_methodology ?? "",
    test_data_source: bot.test_data_source,
    cost_assumptions: bot.cost_assumptions,
    risk_disclosure: bot.risk_disclosure ?? "",
    demo_video_url: bot.demo_video_url ?? "",
    performance_report_url: bot.performance_report_url ?? "",
    listing_status: bot.listing_status,
  };
}

export function BotsManagement() {
  const [bots, setBots] = useState<Bot[]>([]);
  const [forms, setForms] = useState<Record<number, BotForm>>({});
  const [loading, setLoading] = useState(true);
  const [busyBotId, setBusyBotId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [creating, setCreating] = useState(false);
  const [createForm, setCreateForm] = useState<BotForm>(EMPTY_FORM);

  useEffect(() => {
    const controller = new AbortController();
    async function loadBots() {
      try {
        const response = await fetch(`${API_URL}/api/admin/bots`, {
          credentials: "include",
          headers: getAuthHeaders(),
          signal: controller.signal,
        });
        const result = await response.json() as { bots?: Bot[]; error?: string };
        if (!response.ok) throw new Error(result.error ?? "Could not load bot listings.");
        const loadedBots = result.bots ?? [];
        setBots(loadedBots);
        setForms(Object.fromEntries(loadedBots.map((bot) => [bot.id, toForm(bot)])));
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

  function updateForm(botId: number, field: keyof BotForm, value: string) {
    setForms((current) => ({ ...current, [botId]: { ...current[botId], [field]: value } }));
    setNotice("");
  }

  async function saveBot(event: FormEvent<HTMLFormElement>, botId: number) {
    event.preventDefault();
    const form = forms[botId];
    if (!form) return;
    setBusyBotId(botId);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`${API_URL}/api/admin/bots/${botId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        credentials: "include",
        body: JSON.stringify({
          ...form,
          monthly_price: Number(form.monthly_price),
          demo_video_url: form.demo_video_url.trim(),
          performance_report_url: form.performance_report_url.trim(),
        }),
      });
      const result = await response.json() as { bot?: Bot; error?: string };
      if (!response.ok || !result.bot) throw new Error(result.error ?? "Could not save this bot listing.");
      const savedBot = result.bot;
      setBots((current) => current.map((bot) => bot.id === botId ? savedBot : bot));
      setForms((current) => ({ ...current, [botId]: toForm(savedBot) }));
      setNotice(`${savedBot.name} listing saved.`);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save this bot listing.");
    } finally {
      setBusyBotId(null);
    }
  }

  async function createBot(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusyBotId(-1);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`${API_URL}/api/admin/bots`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        credentials: "include",
        body: JSON.stringify({
          ...createForm,
          monthly_price: Number(createForm.monthly_price),
          demo_video_url: createForm.demo_video_url.trim(),
          performance_report_url: createForm.performance_report_url.trim(),
        }),
      });
      const result = await response.json() as { bot?: Bot; error?: string };
      if (!response.ok || !result.bot) throw new Error(result.error ?? "Could not create bot listing.");
      const bot = result.bot;
      setBots((current) => [...current, bot]);
      setForms((current) => ({ ...current, [bot.id]: toForm(bot) }));
      setCreateForm(EMPTY_FORM);
      setCreating(false);
      setNotice(`${bot.name} listing created. Upload its package before members can download it.`);
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Could not create bot listing.");
    } finally {
      setBusyBotId(null);
    }
  }

  async function uploadPackage(bot: Bot, file: File) {
    if (file.size === 0 || file.size > 25 * 1024 * 1024) {
      setError(file.size === 0 ? "The selected package is empty." : "Bot packages must be 25 MB or smaller.");
      return;
    }
    if (!/\.(apk|ex4|ex5|zip)$/i.test(file.name)) {
      setError("Choose an Android APK, MT4/MT5 package, or ZIP file.");
      return;
    }
    setBusyBotId(bot.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch(
        `${API_URL}/api/admin/bots/${bot.id}/package?filename=${encodeURIComponent(file.name)}`,
        {
          method: "PUT",
          credentials: "include",
          headers: { "Content-Type": "application/octet-stream", ...getAuthHeaders() },
          body: file,
        },
      );
      const result = await response.json() as { package_file_name?: string; error?: string };
      if (!response.ok || !result.package_file_name) throw new Error(result.error ?? "Could not upload the bot package.");
      setBots((current) => current.map((item) => item.id === bot.id
        ? { ...item, package_file_name: result.package_file_name ?? null }
        : item));
      setNotice(`${result.package_file_name} uploaded. Signed-in members can download it when the listing is published.`);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Could not upload the bot package.");
    } finally {
      setBusyBotId(null);
    }
  }

  async function uploadDemoVideo(bot: Bot, file: File) {
    if (file.size === 0 || file.size > MAX_DEMO_VIDEO_BYTES) {
      setError(file.size === 0 ? "The selected video is empty." : "Demo videos must be 100 MB or smaller.");
      return;
    }
    const extension = file.name.split(".").at(-1)?.toLowerCase();
    const contentType = extension === "mp4" ? "video/mp4" : extension === "webm" ? "video/webm" : "";
    if (!contentType) {
      setError("Choose an MP4 or WebM video.");
      return;
    }

    setBusyBotId(bot.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch(
        `${API_URL}/api/admin/bots/${bot.id}/demo-video?filename=${encodeURIComponent(file.name)}`,
        {
          method: "PUT",
          credentials: "include",
          headers: { "Content-Type": contentType, ...getAuthHeaders() },
          body: file,
        },
      );
      const result = await response.json() as { demo_video_file_name?: string; error?: string };
      if (!response.ok || !result.demo_video_file_name) throw new Error(result.error ?? "Could not upload the demo video.");
      setBots((current) => current.map((item) => item.id === bot.id
        ? { ...item, demo_video_file_name: result.demo_video_file_name ?? null }
        : item));
      setNotice(`${result.demo_video_file_name} uploaded. Members can use the native player controls.`);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Could not upload the demo video.");
    } finally {
      setBusyBotId(null);
    }
  }

  async function removeDemoVideo(bot: Bot) {
    setBusyBotId(bot.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`${API_URL}/api/admin/bots/${bot.id}/demo-video`, {
        method: "DELETE",
        credentials: "include",
        headers: getAuthHeaders(),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not remove the uploaded demo video.");
      setBots((current) => current.map((item) => item.id === bot.id
        ? { ...item, demo_video_file_name: null }
        : item));
      setNotice("Uploaded demo video removed. The external video link, if set, will be used instead.");
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : "Could not remove the uploaded demo video.");
    } finally {
      setBusyBotId(null);
    }
  }

  function formFields(form: BotForm, onChange: (field: keyof BotForm, value: string) => void) {
    return (
      <div className="bots-admin-fields">
        <label>Product name<input value={form.name} onChange={(event) => onChange("name", event.target.value)} minLength={2} maxLength={120} required /></label>
        <label>Legacy monthly price (USD; no longer charged)<input type="number" value={form.monthly_price} onChange={(event) => onChange("monthly_price", event.target.value)} min="0" max="99999999.99" step="0.01" required /></label>
        <label className="wide">Description<textarea value={form.description} onChange={(event) => onChange("description", event.target.value)} maxLength={2000} rows={3} required /></label>
        <label>Platform compatibility<input value={form.platform_compatibility} onChange={(event) => onChange("platform_compatibility", event.target.value)} maxLength={255} required /></label>
        <label>Setup and delivery details<textarea value={form.setup_information} onChange={(event) => onChange("setup_information", event.target.value)} maxLength={2000} rows={2} required /></label>
        <label className="wide">Verified specifications (one item per line)<textarea value={form.specifications} onChange={(event) => onChange("specifications", event.target.value)} maxLength={5000} rows={4} required /></label>
        <fieldset className="bots-performance-fields">
          <legend>Performance transparency</legend>
          <p>Only enter claims supported by records you have reviewed. The storefront identifies who tested it and what assumptions were used; it does not independently audit results.</p>
          <label>Evidence type<select value={form.test_type} onChange={(event) => onChange("test_type", event.target.value)}><option value="not_provided">Not provided</option><option value="backtest">Backtest</option><option value="demo_forward_test">Demo forward test</option><option value="live_verified">Live test (records verified by admin)</option></select></label>
          <label>Test period<input value={form.test_period} onChange={(event) => onChange("test_period", event.target.value)} maxLength={120} required placeholder="e.g. Jan–Jun 2025, demo account" /></label>
          <label className="wide">Testing methodology<textarea value={form.test_methodology} onChange={(event) => onChange("test_methodology", event.target.value)} maxLength={5000} rows={3} placeholder="Describe the rules, sample, and how the test was run." /></label>
          <label>Data source / broker<input value={form.test_data_source} onChange={(event) => onChange("test_data_source", event.target.value)} maxLength={255} required /></label>
          <label>Costs and assumptions<input value={form.cost_assumptions} onChange={(event) => onChange("cost_assumptions", event.target.value)} maxLength={500} required placeholder="Spread, commission, slippage, leverage assumptions" /></label>
          <label className="wide">Product-specific risk disclosure<textarea value={form.risk_disclosure} onChange={(event) => onChange("risk_disclosure", event.target.value)} maxLength={3000} rows={3} placeholder="Known limitations, drawdown behavior, market conditions, and risks." /></label>
          <label className="wide">Supporting report link (HTTPS)<input type="url" value={form.performance_report_url} onChange={(event) => onChange("performance_report_url", event.target.value)} maxLength={1000} placeholder="https://…" /></label>
          <label className="wide">External demo video link (YouTube or Vimeo)<input type="url" value={form.demo_video_url} onChange={(event) => onChange("demo_video_url", event.target.value)} maxLength={1000} placeholder="https://youtu.be/… or https://vimeo.com/…" /></label>
        </fieldset>
        <label>Storefront visibility<select value={form.listing_status} onChange={(event) => onChange("listing_status", event.target.value)}><option value="published">Published</option><option value="hidden">Hidden from members</option></select></label>
      </div>
    );
  }

  return (
    <section className="bots-admin">
      <header className="bots-admin-heading">
        <div>
          <span className="eyebrow dark-eyebrow">PRODUCT MANAGEMENT</span>
          <h1>Bots storefront</h1>
          <p>Add bot listings, upload packages and demo videos, and choose which listings members see. Published packages are free for signed-in members.</p>
        </div>
      </header>

      <div className="bots-admin-notice">
        Upload only reviewed bot packages and setup videos. Videos may be MP4 or WebM up to 100 MB. Package files use temporary local storage and may need to be uploaded again after an API restart or redeploy. Publish performance evidence and assumptions accurately; the disclosure is not an independent audit or a profit guarantee.
      </div>
      {error && <p className="admin-message error" role="alert">{error}</p>}
      {notice && <p className="admin-message success" role="status">{notice}</p>}
      {loading && <p className="admin-empty">Loading bot listings…</p>}
      {!loading && !error && !bots.length && <p className="admin-empty">No bot listings were found. Apply the bot storefront database migration and reload.</p>}

      <button className="primary-button bots-create-toggle" type="button" onClick={() => setCreating((value) => !value)} aria-expanded={creating}>
        {creating ? "Cancel" : "Add a bot"}
      </button>
      {creating && (
        <form className="bots-admin-card bots-create-form" onSubmit={(event) => void createBot(event)}>
          <h2>New bot listing</h2>
          {formFields(createForm, (field, value) => setCreateForm((current) => ({ ...current, [field]: value })))}
          <button className="primary-button" type="submit" disabled={busyBotId !== null}>{busyBotId === -1 ? "Creating…" : "Create listing"}</button>
        </form>
      )}

      <div className="bots-admin-list">
        {bots.map((bot) => {
          const form = forms[bot.id];
          if (!form) return null;
          return (
            <form className="bots-admin-card" key={bot.id} onSubmit={(event) => void saveBot(event, bot.id)}>
              <div className="bots-admin-card-heading">
                <div><span className="bots-admin-slug">{bot.slug}</span><h2>{bot.name}</h2></div>
                <span className={`bots-admin-status ${bot.listing_status}`}>{bot.listing_status}</span>
              </div>
              {formFields(form, (field, value) => updateForm(bot.id, field, value))}
              <label className="bots-package-upload">
                <span>Setup package (APK, MT4/MT5, or ZIP; up to 25 MB) {bot.package_file_name ? <strong>Current: {bot.package_file_name}</strong> : <strong>Not uploaded — downloads unavailable</strong>}</span>
                <span>Upload only reviewed builds. APK format is checked; publisher signature and app safety are not independently verified here.</span>
                <input
                  type="file"
                  accept=".apk,.ex4,.ex5,.zip"
                  disabled={busyBotId !== null}
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    if (file) void uploadPackage(bot, file);
                    event.currentTarget.value = "";
                  }}
                />
              </label>
              <label className="bots-package-upload">
                <span>Demo setup video (MP4 or WebM, up to 100 MB) {bot.demo_video_file_name && <strong>Current: {bot.demo_video_file_name}</strong>}</span>
                <input
                  type="file"
                  accept="video/mp4,video/webm,.mp4,.webm"
                  disabled={busyBotId !== null}
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    if (file) void uploadDemoVideo(bot, file);
                    event.currentTarget.value = "";
                  }}
                />
                <span>Uploaded videos use the browser’s native playback controls and take priority over the external link.</span>
                {bot.demo_video_file_name && (
                  <button className="bot-video-remove" type="button" disabled={busyBotId !== null} onClick={() => void removeDemoVideo(bot)}>
                    Remove uploaded video
                  </button>
                )}
              </label>
              <div className="bots-admin-card-footer">
                <span>Signed-in members can download this package for free once it is uploaded and the listing is published.</span>
                <button className="primary-button" type="submit" disabled={busyBotId !== null}>{busyBotId === bot.id ? "Saving…" : "Save listing"}</button>
              </div>
            </form>
          );
        })}
      </div>
    </section>
  );
}
