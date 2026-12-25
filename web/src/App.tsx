import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown, ArrowUpRight, Brain, Check, ChevronDown, CircleHelp, Clock3,
  Heart, LogOut, Menu, MessageCircle, Moon, MoreHorizontal, Plus, Send,
  Settings2, ShieldCheck, Sparkles, SquarePen, Sun, UserRound, X, Zap, Eye, EyeOff,
} from "lucide-react";
import PeraiaMascot from "./PeraiaMascot";

const API = (import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? "http://localhost:8091" : "/api")).replace(/\/$/, "");
const MODEL_LABEL = "Google Gemini";
const GOOGLE_MODEL_PRIORITY = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3.8-flash",
  "gemini-3.7-flash",
  "gemini-3.6-flash",
  "gemini-3.5-flash",
  "gemini-helium",
  "gemini-3-flash-preview",
  "gemini-2.5-flash-lite",
  "gemini-2.5-flash",
];

type ResolvedGoogleModel = { puterId: string; storageId: string; name: string };

async function resolveGoogleModels(puter: NonNullable<Window["puter"]>): Promise<ResolvedGoogleModel[]> {
  // Use Puter's documented all-model catalogue. Provider labels differ between
  // services (for example, the Google service can be exposed as "googlesvg"),
  // so do not gate discovery on a hard-coded listModelProviders() label.
  const models = await puter.ai.listModels();
  if (!Array.isArray(models)) {
    throw new Error("Puter returned an invalid AI model catalogue. Refresh the page and retry.");
  }

  const isDirectGoogleGemini = (model: typeof models[number]) => {
    const identifiers = [model.id, model.puterId, ...(model.aliases || [])]
      .filter(Boolean).map(value => String(value).toLowerCase());
    const hasGemini = identifiers.some(value => value.includes("gemini"));
    if (!hasGemini) return false;

    const qualified = String(model.puterId || "");
    const colon = qualified.indexOf(":");
    if (colon >= 0) {
      const service = qualified.slice(0, colon).toLowerCase();
      const route = qualified.slice(colon + 1).toLowerCase();
      const routeProvider = route.split("/")[0];
      // Reject OpenRouter/other aggregators even when they alias a Google model.
      return /^(?:google|googlesvg|google-ai-studio)$/i.test(service) &&
        /^(?:google|googlesvg)$/i.test(routeProvider);
    }

    const provider = String(model.provider || "").toLowerCase();
    const hasGoogleModelId = identifiers.some(value =>
      value.startsWith("google/gemini/") ||
      value.startsWith("google/gemini-") ||
      value.startsWith("google:gemini/")
    );
    return /^(?:google|googlesvg|google-ai-studio)$/i.test(provider) || hasGoogleModelId;
  };

  const geminiModels = models.filter(model => {
    if (!model.puterId || !isDirectGoogleGemini(model)) return false;
    const textInput = model.modalities?.input;
    return !Array.isArray(textInput) || textInput.includes("text");
  });

  const matches = (model: typeof geminiModels[number], slug: string) => {
    const identifiers = [model.id, model.puterId, ...(model.aliases || [])]
      .filter(Boolean).map(value => String(value).toLowerCase());
    return identifiers.some(value =>
      value === slug || value.endsWith("/" + slug) || value.endsWith(":" + slug)
    );
  };
  const ordered = [
    ...GOOGLE_MODEL_PRIORITY
      .map(slug => geminiModels.find(model => matches(model, slug)))
      .filter((model): model is typeof geminiModels[number] => Boolean(model)),
    ...geminiModels,
  ];

  const seen = new Set<string>();
  const resolved: ResolvedGoogleModel[] = [];
  for (const model of ordered) {
    const puterId = String(model.puterId || "");
    if (!puterId || seen.has(puterId)) continue;
    seen.add(puterId);

    const qualifiedPath = puterId.includes(":") ? puterId.slice(puterId.indexOf(":") + 1) : "";
    const id = String(model.id || qualifiedPath || puterId);
    const modelPath = id.includes("/") ? id.slice(id.lastIndexOf("/") + 1) : id;
    const storageId = id.toLowerCase().startsWith("google/")
      ? id
      : "google/" + modelPath;

    resolved.push({
      puterId,
      storageId,
      name: model.name || id,
    });
  }

  if (!resolved.length) {
    throw new Error("Puter's model catalogue did not return a directly served Google Gemini chat model for the connected account. Reconnect the intended Puter account, then retry.");
  }
  return resolved;
}


type User = { id: string; email: string; profile: Profile; onboarding?: { completed?: boolean } };
type Profile = {
  name: string; language: string; interests: string[]; communicationStyle: string;
  companionshipGoals: string; notifications: boolean; proactiveCheckIns: boolean;
  quietHours: string; quietMode: boolean; meetingMode: boolean; studyMode: boolean; sleepMode: boolean;
  personalization: { lifeStage?: string; occupation?: string; about?: string; favoriteTopics?: string[]; companionStyle?: string };
};
type Message = { id: string; role: "user" | "peraia"; text: string; time: string; provider?: string };
type Memory = { id: string; type: string; text: string; importance?: number; confidence?: number };
type Conversation = { id: string; title: string; updatedAt: string };

const emptyProfile: Profile = {
  name: "", language: "English", interests: [], communicationStyle: "Warm and natural",
  companionshipGoals: "A steady, thoughtful companion",
  notifications: true, proactiveCheckIns: true, quietHours: "22:00-07:00",
  quietMode: false, meetingMode: false, studyMode: false, sleepMode: false,
  personalization: { companionStyle: "friend", favoriteTopics: [] },
};

async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set("Content-Type", "application/json");
  headers.set("X-Peraia-Client", "web");
  const response = await fetch(`${API}${path}`, {
    ...options, headers, credentials: "include",
  });
  const raw = await response.text();
  let data: any = {};
  try { data = raw ? JSON.parse(raw) : {}; } catch { /* non-JSON response */ }
  if (!response.ok) throw new Error(data?.error || `Request failed (${response.status})`);
  return data as T;
}

function timeLabel(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

let localPuterRequestActive = false;
const PUTER_REQUEST_LOCK = "peraia:puter-gemini-request";
const PUTER_MIN_REQUEST_GAP_MS = 1_000;

async function withPuterRequestGuard<T>(request: () => Promise<T>): Promise<T> {
  const execute = async () => {
    if (localPuterRequestActive) {
      throw new Error("A Gemini response is already running in this tab. Please wait for it to finish.");
    }
    localPuterRequestActive = true;
    try {
      let lastRequestAt = 0;
      try {
        lastRequestAt = Number(window.localStorage.getItem(PUTER_REQUEST_LOCK) || 0);
      } catch {
        // Storage may be disabled; the Web Lock still serializes supported browsers.
      }
      const waitMs = Math.max(0, PUTER_MIN_REQUEST_GAP_MS - (Date.now() - lastRequestAt));
      if (waitMs > 0) await new Promise<void>(resolve => window.setTimeout(resolve, waitMs));
      try {
        window.localStorage.setItem(PUTER_REQUEST_LOCK, String(Date.now()));
      } catch {
        // Rate limiting is still enforced by Puter when browser storage is unavailable.
      }
      return await request();
    } finally {
      localPuterRequestActive = false;
    }
  };

  // The exclusive origin-wide lock also prevents two Peraia tabs from generating
  // at the same time. A one-second minimum gap stays well below Puter's free-tier
  // rolling-window limit; Puter remains the authoritative quota enforcer.
  if (navigator.locks?.request) {
    return navigator.locks.request(
      PUTER_REQUEST_LOCK,
      { mode: "exclusive", ifAvailable: true },
      lock => {
        if (!lock) {
          throw new Error("Another Peraia tab is using Gemini. Wait for that response to finish, then try again.");
        }
        return execute();
      },
    );
  }
  return execute();
}

function friendlyPuterError(error: unknown): string {
  const raw = error instanceof Error
    ? error.message
    : String((error as { message?: unknown; code?: unknown } | null)?.message || error || "Puter request failed.");
  const detail = raw.toLowerCase();
  if (/(402|insufficient_funds|subscription_required|credit.*(empty|spent|limit)|quota.*(exhaust|limit))/.test(detail)) {
    return "Your Puter AI allowance is exhausted or this model request requires a paid plan. Check your Puter account's usage or plan, then retry. Peraia will not switch to another model provider.";
  }
  if (/(429|too_many_requests|upstream_rate_limited|rate.?limit|concurrent.?request)/.test(detail)) {
    return "Puter is rate-limiting this account right now. Wait a little before sending another message. Peraia allows only one Gemini generation at a time in this browser and spaces requests apart.";
  }
  if (/(401|403|unauthorized|not_signed_in|authentication)/.test(detail)) {
    return "Your Puter authorization may have expired. Reconnect your Puter account, then try again.";
  }
  return raw;
}


function App() {
  const [user, setUser] = useState<User | null>(null);
  const [setupRequired, setSetupRequired] = useState(false);
  const [setupName, setSetupName] = useState("");
  const [setupLanguage, setSetupLanguage] = useState("English");
  const [setupInterests, setSetupInterests] = useState("");
  const [setupPersona, setSetupPersona] = useState("friend");
  const [setupBusy, setSetupBusy] = useState(false);
  const [puterReady, setPuterReady] = useState(false);
  const [puterUser, setPuterUser] = useState<{ uuid: string; username?: string } | null>(null);
  const [puterConnecting, setPuterConnecting] = useState(false);
  const [checking, setChecking] = useState(true);
  const [mode, setMode] = useState<"login" | "register">("register");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [memories, setMemories] = useState<Memory[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [streamingText, setStreamingText] = useState("");
  const [pageError, setPageError] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [mobileSidebar, setMobileSidebar] = useState(false);
  const [trainingConsent, setTrainingConsent] = useState(false);
  const [trainingBusy, setTrainingBusy] = useState(false);
  const [proactive, setProactive] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const userProfile = user?.profile || emptyProfile;

  const refreshPuter = useCallback(async () => {
    const p = window.puter;
    if (!p) { setPuterReady(false); return; }
    setPuterReady(true);
    if (!p.auth.isSignedIn()) { setPuterUser(null); return; }
    try {
      const identity = await p.auth.getUser();
      if (!identity?.uuid) throw new Error("Puter did not return a stable account identifier.");
      const status = await api<{ linked: boolean; hasLink: boolean }>("/puter-link/verify", {
        method: "POST", body: JSON.stringify({ uuid: identity.uuid }),
      });
      if (status.linked) {
        setPuterUser(identity);
        return;
      }
      if (!status.hasLink) {
        await api("/puter-link", { method: "PUT", body: JSON.stringify({ uuid: identity.uuid, username: identity.username || "" }) });
        setPuterUser(identity);
        return;
      }
      setPuterUser(null);
      setPageError("This Peraia account is linked to a different Puter account. Use “Switch Puter account” to reconnect the intended account.");
    } catch (error) {
      setPuterUser(null);
      setPageError(error instanceof Error ? error.message : "Unable to verify your Puter account.");
    }
  }, []);

  const loadWorkspace = useCallback(async () => {
    const me = await api<{ user: User }>("/me");
    const normalizedProfile = {
      ...emptyProfile,
      ...me.user.profile,
      personalization: { ...emptyProfile.personalization, ...me.user.profile?.personalization },
    };
    setUser({ ...me.user, profile: normalizedProfile });
    setSetupName(normalizedProfile.name || "");
    setSetupLanguage(normalizedProfile.language || "English");
    setSetupInterests((normalizedProfile.interests || []).join(", "));
    setSetupPersona(normalizedProfile.personalization?.companionStyle || "friend");
    setSetupRequired(!me.user.onboarding?.completed);
    const list = await api<{ conversations: Conversation[] }>("/conversations");
    const current = list.conversations[0] || null;
    setConversation(current);
    if (current) {
      const history = await api<{ messages: Message[] }>(`/conversations/${encodeURIComponent(current.id)}/messages`);
      setMessages(history.messages || []);
    } else setMessages([]);
    const [memoryResult, trainingResult, settingsResult] = await Promise.all([
      api<{ memories: Memory[] }>("/memory"),
      api<{ enabled: boolean }>("/training/consent"),
      api<{ settings: { proactiveMessages?: boolean } }>("/settings"),
    ]);
    setMemories(memoryResult.memories || []);
    setTrainingConsent(Boolean(trainingResult.enabled));
    setProactive(settingsResult.settings?.proactiveMessages !== false);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await api("/me");
        if (!active) return;
        await loadWorkspace();
      } catch {
        if (active) setUser(null);
      } finally {
        if (active) setChecking(false);
      }
    })();
    return () => { active = false; };
  }, [loadWorkspace]);

  useEffect(() => {
    let active = true;
    let pollId: number | undefined;
    const inspectPuter = () => {
      if (!active || !window.puter) return;
      setPuterReady(true);
      if (pollId !== undefined) window.clearInterval(pollId);
      if (user) void refreshPuter();
    };
    inspectPuter();
    pollId = window.setInterval(inspectPuter, 250);
    return () => {
      active = false;
      if (pollId !== undefined) window.clearInterval(pollId);
    };
  }, [user, refreshPuter]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, streamingText]);

  useEffect(() => {
    if (!user || !conversation?.id) return;
    const poll = window.setInterval(async () => {
      try {
        const response = await api<{ messages: Message[] }>(`/conversations/${encodeURIComponent(conversation.id)}/messages`);
        if (response.messages) setMessages(response.messages);
      } catch { /* best-effort background refresh */ }
    }, 45000);
    return () => window.clearInterval(poll);
  }, [user, conversation?.id]);

  async function authenticate() {
    setAuthError("");
    if (mode === "register" && password !== confirmPassword) {
      setAuthError("Your passwords do not match. Please check both fields.");
      return;
    }
    if (password.length < 8) {
      setAuthError("Use at least 8 characters for your password.");
      return;
    }
    setAuthBusy(true);
    try {
      const result = await api<{ user: User }>(`/auth/${mode === "login" ? "login" : "register"}`, {
        method: "POST", body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
      });
      setUser(result.user);
      await loadWorkspace();
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Unable to sign in.");
    } finally { setAuthBusy(false); }
  }

  async function completeSetup() {
    if (!user) return;
    const name = setupName.trim();
    if (!name) { setPageError("Please tell Peraia what to call you."); return; }
    const interests = [...new Set(setupInterests.split(",").map(value => value.trim()).filter(Boolean))].slice(0, 12);
    setSetupBusy(true);
    setPageError("");
    try {
      const profile: Profile = {
        ...user.profile,
        name,
        language: setupLanguage,
        interests,
        communicationStyle: setupPersona === "mentor" ? "Encouraging and practical" :
          setupPersona === "listener" ? "Calm and patient" :
          setupPersona === "romantic" ? "Affectionate, playful and respectful" : "Warm and natural",
        companionshipGoals: setupPersona === "mentor" ? "Thoughtful guidance and accountability" :
          setupPersona === "listener" ? "A patient space to talk and reflect" :
          setupPersona === "romantic" ? "An affectionate AI companion with healthy boundaries" : "A close, curious and supportive friend",
        personalization: { ...user.profile.personalization, companionStyle: setupPersona },
      };
      const result = await api<{ user: User }>("/profile", {
        method: "PUT",
        body: JSON.stringify({ profile }),
      });
      setUser(current => current ? { ...current, ...result.user, profile: { ...emptyProfile, ...result.user.profile, personalization: { ...emptyProfile.personalization, ...result.user.profile.personalization } } } : current);
      setSetupRequired(false);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "Unable to save your companion profile.");
    } finally {
      setSetupBusy(false);
    }
  }

  async function connectPuter(switchAccount = false) {
    setPageError("");
    setPuterConnecting(true);
    try {
      const p = window.puter;
      if (!p) throw new Error("Puter.js is still loading. Refresh the page and try again.");
      // Only an explicit account switch should force the account picker.
      // For first connection, reuse an existing Puter session or let Puter
      // create a temporary user when there is no session.
      if (switchAccount) {
        await p.auth.signIn({ request_auth: true });
      } else if (!p.auth.isSignedIn()) {
        await p.auth.signIn({ attempt_temp_user_creation: true });
      }

      const identity = await p.auth.getUser();
      if (!identity?.uuid) throw new Error("Puter did not return a stable account identifier.");
      // Explicit reconnect permits replacing this Peraia account's previous link,
      // but the database uniqueness constraint prevents sharing one Puter identity across Peraia users.
      await api("/puter-link", { method: "PUT", body: JSON.stringify({ uuid: identity.uuid, username: identity.username || "" }) });
      setPuterUser(identity);
    } catch (error) {
      setPuterUser(null);
      setPageError(error instanceof Error ? error.message : "Puter authorization was not completed.");
    } finally {
      setPuterConnecting(false);
    }
  }

  async function disconnectPuter() {
    try {
      await api("/puter-link", { method: "DELETE", body: "{}" });
      await window.puter?.auth.signOut();
      setPuterUser(null);
    } catch (error) { setPageError(error instanceof Error ? error.message : "Unable to disconnect Puter."); }
  }

  async function signOut() {
    try { await api("/auth/logout", { method: "POST", body: "{}" }); } catch { /* clear local UI either way */ }
    setUser(null); setMessages([]); setConversation(null); setMemories([]);
    setPuterUser(null);
    setPassword("");
  }

  async function sendMessage() {
    const text = input.trim();
    const p = window.puter;
    if (!text || sending || !user || !puterUser || !p) return;
    setInput(""); setSending(true); setStreamingText(""); setPageError("");
    const localUser: Message = { id: `web-${crypto.randomUUID()}`, role: "user", text, time: new Date().toISOString() };
    setMessages(current => [...current, localUser]);
    let prepared: any;
    try {
      prepared = await api("/puter-chat/prepare", {
        method: "POST",
        body: JSON.stringify({ message: text, clientMessageId: localUser.id, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }),
      });
      setConversation(prepared.conversation);
      if (prepared.safetyReply) {
        const safety: Message = { id: prepared.assistantMessageId, role: "peraia", text: prepared.safetyReply, time: prepared.assistantMessageTime || new Date().toISOString(), provider: "safety-policy" };
        setMessages(current => [...current.slice(0, -1), { ...localUser, id: prepared.userMessageId }, safety]);
        return;
      }
      const promptMessages = [
        { role: "system" as const, content: prepared.systemPrompt },
        ...(prepared.messages || []).map((item: any) => ({
          role: item.role === "peraia" || item.role === "assistant" ? "assistant" as const : "user" as const,
          content: String(item.text || item.content || ""),
        })),
      ];
      let activeModelId = "google/gemini";
      const answer = await withPuterRequestGuard(async () => {
        const googleModels = await resolveGoogleModels(p);
        let lastRoutingError: Error | null = null;

        for (const selectedModel of googleModels) {
          let generated = "";
          try {
            const stream = await p.ai.chat(promptMessages, false, {
              // The catalogue's puterId pins this request to the Google-serving
              // service that advertises the model. Puter cross-provider fallback
              // stays disabled; retries below only use this Google catalogue.
              model: selectedModel.puterId,
              fallback: false,
              stream: true,
              temperature: 0.78,
              max_tokens: 560,
            });
            for await (const part of stream) {
              if (part.type === "error") throw new Error(part.message || "Gemini returned a streaming error.");
              if (part.type === "text" && part.text) {
                generated += part.text;
                setStreamingText(generated);
              }
            }
            const result = generated.trim();
            if (!result) throw new Error("Gemini returned an empty response. Please try again.");
            activeModelId = selectedModel.storageId;
            return result;
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            const isModelRoutingError = /(not served by provider|model.*(?:not served|not found|not available)|unknown model|unsupported model)/i.test(message);
            if (!isModelRoutingError || generated.length > 0) throw error;
            lastRoutingError = error instanceof Error ? error : new Error(message);
          }
        }

        throw lastRoutingError || new Error("No currently served Google Gemini model was available to this Puter account.");
      });
      const completed = await api<{ assistantMessage: { id: string; text: string; time: string } }>("/puter-chat/complete", {
        method: "POST",
        body: JSON.stringify({
          conversationId: prepared.conversation.id,
          userMessageId: prepared.userMessageId,
          reply: answer,
          model: activeModelId,
        }),
      });
      const userRow: Message = { ...localUser, id: prepared.userMessageId };
      const assistantRow: Message = {
        id: completed.assistantMessage.id,
        role: "peraia",
        text: completed.assistantMessage.text,
        time: completed.assistantMessage.time,
        provider: activeModelId || MODEL_LABEL,
      };
      setMessages(current => [...current.filter(m => m.id !== localUser.id), userRow, assistantRow]);
      try { setMemories((await api<{ memories: Memory[] }>("/memory")).memories || []); } catch { /* memory refresh is non-critical */ }
    } catch (error) {
      setPageError(friendlyPuterError(error));
      // Keep the user message visible; it has already been saved by /prepare when that call succeeded.
    } finally {
      setSending(false); setStreamingText("");
      window.setTimeout(() => composerRef.current?.focus(), 30);
    }
  }

  async function savePersona(value: string) {
    if (!user) return;
    const next = { ...user.profile, personalization: { ...user.profile.personalization, companionStyle: value } };
    setSavingSettings(true);
    try {
      const result = await api<{ user: User }>("/profile", { method: "PUT", body: JSON.stringify({ profile: next }) });
      setUser(current => current ? { ...current, profile: { ...current.profile, ...result.user.profile } } : current);
    } catch (error) { setPageError(error instanceof Error ? error.message : "Unable to save persona."); }
    finally { setSavingSettings(false); }
  }

  async function updateTraining(enabled: boolean) {
    setTrainingBusy(true);
    try {
      await api("/training/consent", { method: "PUT", body: JSON.stringify({ enabled }) });
      setTrainingConsent(enabled);
    } catch (error) { setPageError(error instanceof Error ? error.message : "Unable to update training preference."); }
    finally { setTrainingBusy(false); }
  }

  async function updateProactive(enabled: boolean) {
    setSavingSettings(true);
    try {
      await api("/settings", { method: "PUT", body: JSON.stringify({ proactiveMessages: enabled }) });
      setProactive(enabled);
    } catch (error) { setPageError(error instanceof Error ? error.message : "Unable to update check-ins."); }
    finally { setSavingSettings(false); }
  }

  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  }, []);

  if (checking) return <div className="boot"><div className="brand-mark">P</div><p>Preparing your space…</p></div>;

  if (!user) return (
    <main className="auth-shell reference-auth-shell">
      <section className="auth-panel reference-auth-panel">
        <form className="auth-card reference-auth-card" onSubmit={event => { event.preventDefault(); void authenticate(); }}>
          <div className="reference-brand"><span className="reference-brand-mark">p</span><span>peraia</span></div>
          <div className="reference-auth-heading">
            <span className="eyebrow dark">{mode === "login" ? "WELCOME BACK" : "YOUR SPACE STARTS HERE"}</span>
            <h2>{mode === "login" ? "Good to see you again." : "A little closer, every day."}</h2>
            <p className="muted">{mode === "login" ? "Sign in to continue your conversations and pick up right where you left off." : "One account for your conversations, memories and everything that makes your space yours."}</p>
          </div>
          <div className="auth-tabs reference-auth-tabs">
            <button type="button" className={mode === "register" ? "active" : ""} onClick={() => { setMode("register"); setAuthError(""); setConfirmPassword(""); }}>Create account</button>
            <button type="button" className={mode === "login" ? "active" : ""} onClick={() => { setMode("login"); setAuthError(""); setConfirmPassword(""); }}>Sign in</button>
          </div>
          <label className="reference-field">Email address
            <input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" required />
          </label>
          <label className="reference-field">Password
            <span className="reference-password-wrap">
              <input type={passwordVisible ? "text" : "password"} autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 8 characters" minLength={8} required />
              <button type="button" className="password-visibility" aria-label={passwordVisible ? "Hide password" : "Show password"} onClick={() => setPasswordVisible(value => !value)}>{passwordVisible ? <EyeOff size={17}/> : <Eye size={17}/>}</button>
            </span>
          </label>
          {mode === "register" && <>
            <label className="reference-field">Confirm password
              <span className="reference-password-wrap">
                <input type={confirmVisible ? "text" : "password"} autoComplete="new-password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} placeholder="Enter your password again" minLength={8} required />
                <button type="button" className="password-visibility" aria-label={confirmVisible ? "Hide confirmation" : "Show confirmation"} onClick={() => setConfirmVisible(value => !value)}>{confirmVisible ? <EyeOff size={17}/> : <Eye size={17}/>}</button>
              </span>
            </label>
            <div className="reference-password-meta">
              <span>Password strength</span>
              <div className="reference-strength" aria-label={password.length >= 12 && /[A-Z]/.test(password) && /[0-9]/.test(password) && /[^A-Za-z0-9]/.test(password) ? "Strong password" : password.length >= 8 ? "Fair password" : "Password too short"}>
                {[0,1,2,3].map(index => <i key={index} className={password.length >= (index === 0 ? 8 : index === 1 ? 10 : index === 2 ? 12 : 14) ? "filled" : ""}/>)}
              </div>
              <span>{password.length >= 14 && /[A-Z]/.test(password) && /[0-9]/.test(password) && /[^A-Za-z0-9]/.test(password) ? "Strong" : password.length >= 8 ? "Keep it unique" : "8+ characters"}</span>
            </div>
          </>}
          {mode === "register" && confirmPassword && password !== confirmPassword && <div className="reference-inline-error">Passwords do not match yet.</div>}
          {authError && <div className="error-note" role="alert">{authError}</div>}
          <button className="primary-btn full reference-submit" type="submit" disabled={authBusy || !email.trim() || password.length < 8 || (mode === "register" && !confirmPassword)}>
            {authBusy ? "Opening your space…" : mode === "login" ? "Sign in to Peraia" : "Create my account"} <ArrowUpRight size={17}/>
          </button>
          <div className="auth-note reference-auth-note"><ShieldCheck size={14}/> Your Peraia account keeps your login, conversations and memories together.</div>
          <div className="reference-auth-legal">By continuing, you agree to use Peraia thoughtfully and keep your account secure.</div>
        </form>
      </section>
      <aside className="auth-art reference-auth-art">
        <div className="reference-art-glow reference-art-glow-one"/>
        <div className="reference-art-glow reference-art-glow-two"/>
        <div className="auth-brand reference-hero-brand"><span className="reference-brand-mark">p</span><span>peraia</span></div>
        <div className="reference-hero-content">
          <PeraiaMascot className="reference-auth-mascot"/>
          <span className="eyebrow">A LITTLE CLOSER</span>
          <h1>Talk. Feel heard.<br/><em>Grow at your pace.</em></h1>
          <p>A thoughtful companion for the little things, the big things, and everything in between.</p>
        </div>
        <div className="auth-foot reference-auth-foot"><span><ShieldCheck size={15}/> Private by design. Yours to shape.</span><span>PERAIA</span></div>
      </aside>
    </main>
  );

  if (user && setupRequired) return (
    <main className="connect-shell">
      <div className="connect-card setup-card reference-setup-card">
        <div className="reference-setup-mascot"><PeraiaMascot className="setup-mascot"/></div>
        <div className="brand-mark">P</div>
        <span className="eyebrow dark">LET'S MAKE THIS YOURS</span>
        <h1>How should Peraia know you?</h1>
        <p>A few details help Peraia remember the right things, speak your language and show up in the way you prefer. You can change these choices anytime.</p>
        <label className="setup-field">What should Peraia call you?
          <input value={setupName} onChange={event => setSetupName(event.target.value)} maxLength={80} placeholder="Your name" autoComplete="given-name"/>
        </label>
        <label className="setup-field">Your preferred language
          <select value={setupLanguage} onChange={event => setSetupLanguage(event.target.value)}>
            <option>English</option><option>Nepali</option><option>Hindi</option><option>Spanish</option><option>French</option><option>Other</option>
          </select>
        </label>
        <label className="setup-field">Things you enjoy (optional)
          <input value={setupInterests} onChange={event => setSetupInterests(event.target.value)} maxLength={400} placeholder="Music, football, technology, books…"/>
          <small>Separate interests with commas.</small>
        </label>
        <div className="setup-field">
          <span>Choose your companion style</span>
          <div className="setup-personas">
            {[
              ["friend","Close friend","Warm, curious and gently playful."],
              ["romantic","Romantic companion","Affectionate and expressive, always clear that Peraia is AI."],
              ["mentor","Mentor","Encouraging, thoughtful and practical."],
              ["listener","Calm listener","Patient, gentle and ready to listen."],
            ].map(([value,label,description]) => (
              <button type="button" key={value} className={setupPersona === value ? "setup-persona active" : "setup-persona"} onClick={() => setSetupPersona(value)}>
                <b>{label}</b><span>{description}</span>{setupPersona === value && <Check size={16}/>}
              </button>
            ))}
          </div>
        </div>
        {pageError && <div className="error-note">{pageError}</div>}
        <button className="primary-btn full" disabled={setupBusy || !setupName.trim()} onClick={completeSetup}>{setupBusy ? "Saving your profile…" : "Save my preferences"} <ArrowUpRight size={17}/></button>
        <div className="auth-note"><ShieldCheck size={14}/> Your profile and memories are stored in your private Peraia account.</div>
      </div>
    </main>
  );



  return (
    <div className="app-shell">
      <aside className={mobileSidebar ? "sidebar open" : "sidebar"}>
        <div className="sidebar-head"><div className="brand-lockup"><div className="brand-mark">P</div><span>peraia</span></div><button className="icon-btn mobile-only" onClick={() => setMobileSidebar(false)}><X size={18}/></button></div>
        <div className="new-chat" aria-label="One continuous conversation"><SquarePen size={16}/> <span>Lifetime conversation</span><span className="new-pill">ONE</span></div>
        <div className="sidebar-section"><span className="section-label">YOUR SPACE</span><button className={memoryOpen ? "nav-item selected" : "nav-item"} onClick={() => { setMemoryOpen(v => !v); setSettingsOpen(false); }}><Brain size={17}/> Memories <span className="nav-count">{memories.length}</span></button><button className={settingsOpen ? "nav-item selected" : "nav-item"} onClick={() => { setSettingsOpen(v => !v); setMemoryOpen(false); }}><Settings2 size={17}/> Companion settings</button></div>
        <div className="sidebar-spacer"/>
        <div className="sidebar-model"><div className="model-icon"><PeraiaMascot className="sidebar-mascot"/></div><div><b>Google Gemini</b><span>{puterUser ? `Connected${puterUser.username ? ` · ${puterUser.username}` : ""}` : "Connect to enable AI chat"}</span></div><span className="online-dot"/></div>
        <div className="account-card"><div className="avatar">{(user.profile.name || user.email).slice(0,1).toUpperCase()}</div><div className="account-copy"><b>{user.profile.name || "Your account"}</b><span>{user.email}</span></div><button className="icon-btn" title="Sign out" onClick={signOut}><LogOut size={16}/></button></div>
      </aside>
      {mobileSidebar && <button className="scrim" aria-label="Close menu" onClick={() => setMobileSidebar(false)}/>}
      <main className="main-panel">
        <header className="topbar"><div className="top-left"><button className="icon-btn mobile-only" onClick={() => setMobileSidebar(true)}><Menu size={19}/></button><div><span className="eyebrow dark">YOUR PRIVATE SPACE</span><h2>{greeting}{user.profile.name ? `, ${user.profile.name}` : ""}.</h2></div></div><div className="top-actions"><span className="connection-label"><span className="online-dot"/> {puterUser ? "Google Gemini connected" : "AI not connected"}</span><button className="icon-btn" onClick={() => setSettingsOpen(v => !v)} title="Settings"><Settings2 size={18}/></button></div></header>
        {memoryOpen ? (
          <section className="drawer-view"><div className="drawer-head"><div><span className="eyebrow dark">WHAT PERAIA REMEMBERS</span><h1>Your memories</h1><p>Useful details are retrieved when they matter. You can review them here.</p></div><button className="icon-btn" onClick={() => setMemoryOpen(false)}><X size={18}/></button></div>
            <div className="memory-grid">{memories.length ? memories.map(m => <article className="memory-card" key={m.id}><div className="memory-type">{m.type.replaceAll("_"," ")}</div><p>{m.text}</p><span>Importance {Math.round((m.importance || 0.5)*100)}%</span></article>) : <div className="empty-memory"><Brain size={28}/><b>Your memory will grow with conversation.</b><span>Peraia keeps meaningful details, not just a transcript.</span></div>}</div>
          </section>
        ) : settingsOpen ? (
          <section className="drawer-view"><div className="drawer-head"><div><span className="eyebrow dark">MAKE IT YOURS</span><h1>Companion settings</h1><p>Choose the conversation style that feels right. Peraia remains transparent that it is an AI.</p></div><button className="icon-btn" onClick={() => setSettingsOpen(false)}><X size={18}/></button></div>
            <div className="settings-card"><h3>How should Peraia show up?</h3><div className="persona-options">
              {[
                ["friend","A close friend","Warm, relaxed, curious and gently playful.",Heart],
                ["romantic","Affectionate companion","Tender, expressive and caring; always clear it is AI.",Sparkles],
                ["mentor","Mentor","Encouraging, thoughtful and practical.",Sun],
                ["listener","Calm listener","Patient, validating and never rushed.",Moon],
              ].map(([value,label,desc,Icon]: any) => <button key={value} className={user.profile.personalization?.companionStyle === value ? "persona-option active" : "persona-option"} disabled={savingSettings} onClick={() => savePersona(value)}><Icon size={19}/><span><b>{label}</b><small>{desc}</small></span>{user.profile.personalization?.companionStyle === value && <Check size={17}/>}</button>)}
            </div></div>
            <div className="settings-card"><h3>Gentle check-ins</h3><p>Peraia may send a limited check-in when a meaningful event or recent conversation makes one useful. It respects quiet hours and daily limits.</p><label className="switch-row"><span><b>Allow proactive check-ins</b><small>At most two thoughtful check-ins per day, with cooldowns.</small></span><input type="checkbox" checked={proactive} disabled={savingSettings} onChange={e => updateProactive(e.target.checked)}/></label></div>
            <div className="settings-card"><h3>Improve Peraia (optional)</h3><p>Your chat history stays in your private Peraia database either way. When enabled, new user/assistant pairs are also copied into a separate training dataset for later review. This is off by default and can be revoked.</p><label className="switch-row"><span><b>Contribute future conversations to training</b><small>Only future turns. Turning this off deletes your separate training records.</small></span><input type="checkbox" checked={trainingConsent} disabled={trainingBusy} onChange={e => updateTraining(e.target.checked)}/></label></div>
            <div className="settings-card ai-provider-settings">
              <div className="ai-provider-heading"><div><span className="eyebrow dark">AI PROVIDER</span><h3>Google Gemini</h3></div><span className={puterUser ? "provider-status connected" : "provider-status"}>{puterUser ? "Connected" : "Not connected"}</span></div>
              <p>Connect your own Puter account to generate Gemini replies. Peraia does not need a Gemini API key and does not pay for your AI usage. Puter includes a free monthly allowance; additional usage may require a Puter upgrade.</p>
              {puterUser ? <div className="provider-account-row"><span>Connected account: <b>{puterUser.username || "Puter account"}</b></span><div><button className="inline-link" disabled={puterConnecting} onClick={() => void connectPuter(true)}>Switch account</button><button className="inline-link" disabled={puterConnecting} onClick={() => void disconnectPuter()}>Disconnect</button></div></div> :
                <button className="primary-btn ai-connect-button" disabled={!puterReady || puterConnecting} onClick={() => void connectPuter()}>{puterConnecting ? "Connecting…" : puterReady ? "Connect Puter account" : "Loading secure AI connection…"} <ArrowUpRight size={16}/></button>}
              {pageError && !puterUser && <div className="error-note ai-provider-error" role="alert">{pageError}</div>}
            </div>
            <div className="settings-card subtle-card"><ShieldCheck size={17}/><span>Your Peraia login, profile, conversation and memories are stored under the same account.</span></div>
          </section>
        ) : (
          <section className="chat-view">
            {!puterUser ? (
              <div className="ai-connect-wrap">
                <div className="ai-connect-card">
                  <div className="welcome-symbol"><Sparkles size={24}/></div>
                  <span className="eyebrow dark">ONE-TIME SETUP</span>
                  <h1>Connect Google Gemini</h1>
                  <p>Link a Puter account to turn on private, model-generated replies. Peraia keeps your account, lifetime chat and memories; Gemini handles the response generation through your own Puter allowance.</p>
                  <button className="primary-btn ai-connect-button" disabled={!puterReady || puterConnecting} onClick={() => void connectPuter()}>{puterConnecting ? "Connecting…" : puterReady ? "Connect Puter account" : "Loading secure AI connection…"} <ArrowUpRight size={17}/></button>
                  <div className="ai-connect-foot"><ShieldCheck size={14}/> No Gemini API key is stored in Peraia. Puter's free allowance is subject to its own usage limits; upgrades are optional and controlled by your Puter account.</div>
                  {pageError && <div className="error-note ai-provider-error" role="alert">{pageError}</div>}
                  <button className="inline-link ai-refresh-link" onClick={() => void refreshPuter()}>Already connected? Check connection again</button>
                </div>
              </div>
            ) : (
              <>
            <div className="conversation-meta"><div className="meta-icon"><MessageCircle size={17}/></div><div><b>Lifetime conversation</b><span>One continuous thread · private to your account</span></div><div className="meta-model">GOOGLE GEMINI</div></div>
            <div className="messages" ref={scrollRef}>
              {messages.length === 0 && !sending ? <div className="welcome-block"><div className="welcome-symbol"><Sparkles size={24}/></div><span className="eyebrow dark">A FRESH PAGE, SAME COMPANION</span><h1>What’s on your<br/><em>mind today?</em></h1><p>I’ll keep the important context from our conversations, so you don’t have to start from zero each time.</p><div className="starter-prompts"><button onClick={() => setInput("I want to talk through something on my mind.")}>Talk something through <ArrowUpRight size={14}/></button><button onClick={() => setInput("Help me make sense of my week.")}>Reflect on my week <ArrowUpRight size={14}/></button></div></div> : messages.map(message => <article className={message.role === "user" ? "message-row user-row" : "message-row assistant-row"} key={message.id}><div className="message-avatar">{message.role === "user" ? <UserRound size={16}/> : <Sparkles size={16}/>}</div><div className="message-content"><div className="message-name">{message.role === "user" ? "You" : "Peraia"} <time>{timeLabel(message.time)}</time></div><div className={message.role === "user" ? "bubble user-bubble" : "bubble assistant-bubble"}>{message.text}</div></div></article>)}
              {sending && <article className="message-row assistant-row"><div className="message-avatar"><Sparkles size={16}/></div><div className="message-content"><div className="message-name">Peraia <time>thinking with Peraia</time></div><div className="bubble assistant-bubble">{streamingText || <span className="typing"><i/><i/><i/></span>}</div></div></article>}
              <div className="bottom-anchor"/>
            </div>
            {pageError && <div className="chat-error"><CircleHelp size={15}/>{pageError}<button onClick={() => setPageError("")}><X size={14}/></button></div>}
            <div className="composer-wrap"><div className="composer"><textarea ref={composerRef} rows={1} value={input} onChange={e => setInput(e.target.value)} placeholder="Write what’s on your mind…" onKeyDown={e => { if(e.key === "Enter" && !e.shiftKey){e.preventDefault(); void sendMessage();} }} disabled={sending}/><div className="composer-bottom"><span><ShieldCheck size={13}/> Your conversation is stored privately in Peraia</span><button className="send-btn" disabled={!input.trim() || sending} onClick={() => void sendMessage()}>{sending ? <span className="mini-spinner"/> : <Send size={16}/>}</button></div></div><div className="composer-note">Peraia is an AI companion. It can make mistakes; important decisions deserve a second look.</div></div>
          
              </>
            )}
          </section>
        )}
      </main>
    </div>
  );
}

export default App;
