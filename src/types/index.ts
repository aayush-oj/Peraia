export type Mood =
  | "idle"
  | "listening"
  | "thinking"
  | "happy"
  | "supportive"
  | "curious"
  | "surprised"
  | "confused"
  | "sleeping"
  | "focused"
  | "celebrating"
  | "sad"
  | "stressed"
  | "romantic";
export type Emotion =
  | "neutral"
  | "happy"
  | "sad"
  | "stressed"
  | "excited"
  | "calm"
  | "curious"
  | "lonely"
  | "angry"
  | "supportive";
export type Message = {
  id: string;
  role: "user" | "peraia";
  text: string;
  time: string;
  mood?: Mood;
  emotion?: Emotion;
  provider?: string;
  clientMessageId?: string;
};
export type ChatSession = {
  id: string;
  serverId?: string;
  title: string;
  updatedAt: number;
  messages: Message[];
};
export type UserPersonalization = {
  lifeStage: string;
  occupation: string;
  about: string;
  favoriteTopics: string[];
};
export type UserProfile = {
  name: string;
  language: string;
  interests: string[];
  communicationStyle: string;
  companionshipGoals: string;
  quietHours: string;
  notifications: boolean;
  proactiveCheckIns: boolean;
  quietMode: boolean;
  meetingMode: boolean;
  studyMode: boolean;
  sleepMode: boolean;
  personalization: UserPersonalization;
};
export type UserAccount = {
  id: string;
  email: string;
  profile: UserProfile;
  onboarding: { completed: boolean; answers?: Record<string, unknown> | null };
  createdAt?: string;
};
export type SessionResponse = { token: string; user: UserAccount };
export type ChatResponse = {
  reply: string;
  emotion: Emotion;
  userEmotion?: Emotion;
  risk?: "low" | "moderate" | "high";
  provider?: string;
  conversationId?: string;
  userMessageId?: string;
  userMessageTime?: string;
  assistantMessageId?: string;
  assistantMessageTime?: string;
  failures?: { provider: string; message: string }[];
  error?: boolean;
  action?: { type: string; [key: string]: unknown };
};
export type ConversationSummary = {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
};
export type CheckInResponse = {
  shouldSend: boolean;
  message?: string;
  createdAt?: string;
};
export type Memory = {
  id: string;
  type: string;
  text: string;
  confidence: number;
  createdAt: string;
};
