import AsyncStorage from "@react-native-async-storage/async-storage";
import type {
  ChatResponse,
  CheckInResponse,
  ConversationSummary,
  Message,
  Memory,
  SessionResponse,
  UserAccount,
  UserProfile,
} from "../types";
const API_URL = (
  process.env.EXPO_PUBLIC_API_URL || "http://127.0.0.1:8091"
).replace(/\/$/, "");
const TOKEN_KEY = "peraia.auth.token.v3";
const TIMEOUT = 25000;
async function token() {
  return AsyncStorage.getItem(TOKEN_KEY);
}
export async function saveToken(v: string) {
  await AsyncStorage.setItem(TOKEN_KEY, v);
}
export async function clearToken() {
  await AsyncStorage.removeItem(TOKEN_KEY);
}
async function request<T>(
  path: string,
  options: RequestInit = {},
  auth = true,
): Promise<T> {
  const c = new AbortController(),
    t = setTimeout(() => c.abort(), TIMEOUT),
    h = new Headers(options.headers || {});
  h.set("Content-Type", "application/json");
  if (auth) {
    const x = await token();
    if (x) h.set("Authorization", `Bearer ${x}`);
  }
  try {
    const r = await fetch(`${API_URL}${path}`, {
        ...options,
        headers: h,
        signal: c.signal,
      }),
      raw = await r.text();
    let d: any = {};
    try {
      d = raw ? JSON.parse(raw) : {};
    } catch {}
    if (!r.ok) {
      if (auth && r.status === 401) await clearToken();
      throw new Error(d?.error || `Request failed (${r.status})`);
    }
    return d as T;
  } finally {
    clearTimeout(t);
  }
}
export async function register(email: string, password: string) {
  const d = await request<SessionResponse>(
    "/auth/register",
    { method: "POST", body: JSON.stringify({ email, password }) },
    false,
  );
  await saveToken(d.token);
  return d;
}
export async function login(email: string, password: string) {
  const d = await request<SessionResponse>(
    "/auth/login",
    { method: "POST", body: JSON.stringify({ email, password }) },
    false,
  );
  await saveToken(d.token);
  return d;
}
export async function getMe() {
  return (await request<{ user: UserAccount }>("/me")).user;
}
export async function logout() {
  try {
    await request<{ ok: boolean }>("/auth/logout", { method: "POST" });
  } finally {
    await clearToken();
  }
}
export async function logoutAll() {
  try {
    await request<{ ok: boolean }>("/auth/logout-all", { method: "POST" });
  } finally {
    await clearToken();
  }
}
export async function saveProfile(profile: UserProfile) {
  return (
    await request<{ user: UserAccount }>("/profile", {
      method: "PUT",
      body: JSON.stringify({ profile }),
    })
  ).user;
}
export async function saveOnboardingDraft(
  step: number,
  answers: Partial<UserProfile>,
) {
  return request<{
    onboarding: {
      step: number;
      answers: Record<string, unknown>;
      savedAt: string;
    };
  }>("/profile/onboarding", {
    method: "PATCH",
    body: JSON.stringify({ step, answers }),
  });
}
export async function getConversations() {
  return (
    await request<{ conversations: ConversationSummary[] }>("/conversations")
  ).conversations;
}
export async function createConversation(title = "New chat") {
  return (
    await request<{ conversation: ConversationSummary }>("/conversations", {
      method: "POST",
      body: JSON.stringify({ title }),
    })
  ).conversation;
}
export async function getConversationMessages(id: string) {
  return (
    await request<{ messages: Message[] }>(
      `/conversations/${encodeURIComponent(id)}/messages`,
    )
  ).messages;
}
export async function sendMessage(
  messages: Message[],
  profile: UserProfile,
  conversationId?: string,
  location?: { latitude: number; longitude: number; accuracy?: number },
): Promise<ChatResponse> {
  try {
    const latest = [...messages].reverse().find((m) => m.role === "user");
    let savedLocation = location;
    try {
      if (!savedLocation) {
        const raw = await AsyncStorage.getItem("peraia.location");
        savedLocation = raw ? JSON.parse(raw) : undefined;
      }
    } catch {}
    return await request<ChatResponse>("/chat", {
      method: "POST",
        body: JSON.stringify({
        conversationId,
        clientMessageId: latest?.id,
        message: latest?.text || "",
        messages,
        profile,
        location: savedLocation,
          clientTimeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          clientNow: new Date().toISOString(),
      }),
    });
  } catch (e) {
    return {
      reply: e instanceof Error ? e.message : "Unable to reach Peraia.",
      emotion: "supportive",
      error: true,
      provider: "client-error",
    };
  }
}
export async function getMemories() {
  return (await request<{ memories: Memory[] }>("/memory")).memories;
}
export async function getCheckIn() {
  return request<CheckInResponse>("/check-in", { method: "POST", body: "{}" });
}
export async function getHealth() {
  try {
    return (
      (await request<{ status: string }>("/health", {}, false)).status === "ok"
    );
  } catch {
    return false;
  }
}
export { API_URL, TOKEN_KEY };

export async function deleteConversation(id: string) {
  return request<{ deleted: boolean }>(
    `/conversations/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
}
export async function deleteMemory(id: string) {
  return request<{ forgotten: boolean }>(`/memory/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}
export async function getSettings() {
  return (await request<{ settings: any }>("/settings")).settings;
}
export async function updateSettings(settings: Record<string, unknown>) {
  return (
    await request<{ settings: any }>("/settings", {
      method: "PUT",
      body: JSON.stringify(settings),
    })
  ).settings;
}
export async function exportData() {
  return request<any>("/privacy/export");
}
export async function deleteAccount() {
  return request<{ deleted: boolean }>("/privacy/account", {
    method: "DELETE",
  });
}
export async function registerPushToken(
  expoPushToken: string,
  platform?: string,
) {
  return request<{ ok: boolean }>("/notifications/device", {
    method: "PUT",
    body: JSON.stringify({ expoPushToken, platform }),
  });
}
