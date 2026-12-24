export type MessageDateGroup = {
  key: string;
  label: string;
};

function parseMessageDate(value: string): Date | null {
  if (!value || value.trim().toLowerCase() === "now") return new Date();
  const date = new Date(value);
  if (!Number.isNaN(date.getTime())) return date;
  return null;
}

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function getMessageDateGroup(value: string, reference = new Date()): MessageDateGroup {
  const date = parseMessageDate(value) ?? reference;
  const currentDay = startOfDay(reference);
  const messageDay = startOfDay(date);
  const diffDays = Math.round(
    (currentDay.getTime() - messageDay.getTime()) / 86400000,
  );

  if (diffDays === 0) {
    return { key: dateKey(date), label: "Today" };
  }

  if (diffDays === 1) {
    return { key: dateKey(date), label: "Yesterday" };
  }

  return {
    key: dateKey(date),
    label: date.toLocaleDateString(undefined, {
      weekday: "long",
      month: "long",
      day: "2-digit",
      year: "numeric",
    }),
  };
}

export function formatMessageTime(value: string): string {
  const date = parseMessageDate(value);
  if (!date) return value;
  return date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}
