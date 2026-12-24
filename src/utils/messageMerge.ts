import type { Message } from "../types";

function normalizeText(value: string) {
  return String(value || "").replace(/\s+/g, " ").trim().toLowerCase();
}

function timeMs(value: string) {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : NaN;
}

export function messagesMatch(a: Message, b: Message) {
  if (a.clientMessageId && b.clientMessageId) return a.clientMessageId === b.clientMessageId;
  if (a.role !== b.role || normalizeText(a.text) !== normalizeText(b.text)) return false;
  const at = timeMs(a.time);
  const bt = timeMs(b.time);
  if (Number.isFinite(at) && Number.isFinite(bt)) return Math.abs(at - bt) <= 30_000;
  return true;
}

export function mergeMessages(current: Message[], incoming: Message[]) {
  const merged = [...current];
  for (const message of incoming) {
    const idIdx = message.id
      ? merged.findIndex((existing) => existing.id && existing.id === message.id)
      : -1;
    if (idIdx >= 0) {
      merged[idIdx] = { ...merged[idIdx], ...message };
      continue;
    }
    const idx = merged.findIndex((existing) => messagesMatch(existing, message));
    if (idx >= 0) {
      merged[idx] = { ...merged[idx], ...message, id: message.id || merged[idx].id };
    } else {
      merged.push(message);
    }
  }
  return merged.sort((a, b) => {
    const at = timeMs(a.time);
    const bt = timeMs(b.time);
    if (Number.isFinite(at) && Number.isFinite(bt)) return at - bt;
    return 0;
  });
}
