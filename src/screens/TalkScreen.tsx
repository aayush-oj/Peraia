import React, { useEffect, useMemo, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import {
  Alert,
  Animated,
  AppState,
  Easing,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COLORS, SHADOW } from "../theme/colors";
import { TopBar } from "../components/TopBar";
import { PeraiaSvgIcon } from "../components/PeraiaSvgIcon";
import { getConversationMessages, getConversations, sendMessage } from "../services/api";
import type { ChatSession, Message, UserProfile } from "../types";
import { formatMessageTime, getMessageDateGroup } from "../utils/messageDates";
import { mergeMessages } from "../utils/messageMerge";

let currentLocation:
  | { latitude: number; longitude: number; accuracy?: number }
  | undefined;

void (async () => {
  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status !== "granted") return;
    const position = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    currentLocation = {
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
      accuracy: position.coords.accuracy || undefined,
    };
    await AsyncStorage.setItem("peraia.location", JSON.stringify(currentLocation));
  } catch {}
})();

const HISTORY = "peraia.chat.v3";
const SAVED = "peraia.saved.v3";

let localCounter = 0;
function nextLocalId(prefix: string) {
  localCounter += 1;
  return `${prefix}-${Date.now()}-${localCounter}-${Math.random().toString(36).slice(2, 7)}`;
}

const STICKERS = ["😊", "😂", "❤️", "🥹", "✨", "😌", "🤝", "🔥", "👍", "🎉", "🫶", "😄"];

function renderMessageText(text: string, style: any) {
  return String(text)
    .split(/(\*\*[^*]+\*\*)/g)
    .map((part, index) => {
      const bold = part.startsWith("**") && part.endsWith("**");
      return (
        <Text key={`${index}-${part}`} style={bold ? [style, { fontWeight: "800" }] : style}>
          {bold ? part.slice(2, -2) : part}
        </Text>
      );
    });
}

function fresh(name: string): ChatSession {
  return {
    id: nextLocalId("local"),
    title: "Peraia · Lifetime conversation",
    updatedAt: Date.now(),
    messages: [
      {
        id: nextLocalId("w"),
        role: "peraia",
        text: `Hey ${name || "there"} 👋 What’s on your mind today?`,
        time: new Date().toISOString(),
        mood: "happy",
      },
    ],
  };
}

function hasAiReplyAfter(messages: Message[], index: number) {
  for (let i = index + 1; i < messages.length; i += 1) {
    if (messages[i].role === "user") return false;
    if (messages[i].role === "peraia") return true;
  }
  return false;
}

export function TalkScreen({
  profile,
  email,
  onLogout,
  onOpenMemory,
  onOpenSettings,
}: {
  profile: UserProfile;
  email: string;
  onLogout: () => Promise<void>;
  onOpenMemory: () => void;
  onOpenSettings: () => void;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<any[]>([]);
  const [lifetimeServerId, setLifetimeServerId] = useState<string | undefined>();
  const [accountOpen, setAccountOpen] = useState(false);
  const [featureSheet, setFeatureSheet] = useState<"video" | "audio" | null>(null);
  const [stickerOpen, setStickerOpen] = useState(false);
  const [composerHeight, setComposerHeight] = useState(76);
  const [atBottom, setAtBottom] = useState(true);
  const [inputContentHeight, setInputContentHeight] = useState(44);
  const insets = useSafeAreaInsets();

  const scroll = useRef<ScrollView>(null);
  const submittingRef = useRef(false);
  const pulse = useRef(new Animated.Value(0.3)).current;
  const actionProgress = useRef(new Animated.Value(0)).current;
  const pressScale = useRef(new Animated.Value(1)).current;
  const shouldAutoFollow = useRef(true);
  const userDragging = useRef(false);
  const hasText = text.trim().length > 0;

  const firstUserMessageWithoutReply = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === "user") {
        return hasAiReplyAfter(messages, i) ? null : messages[i].id;
      }
    }
    return null;
  }, [messages]);

  const viewMessages = useMemo(() => {
    const seen = new Set<string>();
    return messages.filter((message) => {
      if (seen.has(message.id)) return false;
      seen.add(message.id);
      return true;
    });
  }, [messages]);

  useEffect(() => {
    let live = true;
    (async () => {
      const [sv, hv] = await Promise.all([
        AsyncStorage.getItem(SAVED),
        AsyncStorage.getItem(HISTORY),
      ]);
      if (!live) return;

      if (sv) {
        try {
          setSaved(JSON.parse(sv));
        } catch {}
      }

      let local: ChatSession[] = [];
      if (hv) {
        try {
          local = JSON.parse(hv);
        } catch {}
      }

      try {
        const remote = await getConversations();
        const ordered = [...remote].sort(
          (a, b) => new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime(),
        );
        let merged: Message[] = [];
        let canonicalServerId: string | undefined;

        for (const conversation of ordered) {
          try {
            const remoteMessages = await getConversationMessages(conversation.id);
            if (!canonicalServerId) canonicalServerId = conversation.id;
            merged = mergeMessages(merged, remoteMessages);
          } catch {}
        }

        if (merged.length) {
          if (!live) return;
          setLifetimeServerId(canonicalServerId);
          setMessages(merged);
          await AsyncStorage.setItem(
            HISTORY,
            JSON.stringify([
              {
                id: canonicalServerId ? `server-${canonicalServerId}` : "lifetime",
                serverId: canonicalServerId,
                title: "Peraia · Lifetime conversation",
                updatedAt: Date.now(),
                messages: merged,
              },
            ]),
          );
          return;
        }
      } catch {}

      const fallback = local[0] || fresh(profile.name);
      if (!live) return;
      setLifetimeServerId(fallback.serverId);
      setMessages(fallback.messages);
    })();

    return () => {
      live = false;
    };
  }, [profile.name]);

  useEffect(() => {
    AsyncStorage.setItem(
      HISTORY,
      JSON.stringify([
        {
          id: lifetimeServerId ? `server-${lifetimeServerId}` : "lifetime",
          serverId: lifetimeServerId,
          title: "Peraia · Lifetime conversation",
          updatedAt: Date.now(),
          messages,
        },
      ]),
    ).catch(() => {});
  }, [messages, lifetimeServerId]);

  useEffect(() => {
    AsyncStorage.setItem(SAVED, JSON.stringify(saved.slice(0, 12))).catch(() => {});
  }, [saved]);

  useEffect(() => {
    if (!busy) return;
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 600, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.3, duration: 600, useNativeDriver: true }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [busy, pulse]);

  useEffect(() => {
    let live = true;
    if (!lifetimeServerId || busy) return undefined;

    const refresh = async () => {
      try {
        const remote = await getConversationMessages(lifetimeServerId);
        if (!live) return;
        setMessages((current) => mergeMessages(current, remote));
      } catch {}
    };

    void refresh();
    const interval = setInterval(refresh, 1000);
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh();
    });

    return () => {
      live = false;
      clearInterval(interval);
      appState.remove();
    };
  }, [busy, lifetimeServerId]);

  useEffect(() => {
    const animation = Animated.timing(actionProgress, {
      toValue: hasText ? 1 : 0,
      duration: 210,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [actionProgress, hasText]);

  function scrollToLatest(animated = true) {
    requestAnimationFrame(() => {
      scroll.current?.scrollToEnd({ animated });
      setAtBottom(true);
      shouldAutoFollow.current = true;
    });
  }

  function handleScroll(event: any) {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    const distance = Math.max(
      0,
      contentSize.height - (contentOffset.y + layoutMeasurement.height),
    );
    const nextAtBottom = distance <= 56;
    setAtBottom(nextAtBottom);
    shouldAutoFollow.current = nextAtBottom;

  }

  async function submit(value = text) {
    const clean = value.trim();
    if (!clean || busy || submittingRef.current) return;
    submittingRef.current = true;

    const userMessage: Message = {
      id: nextLocalId("u"),
      role: "user",
      text: clean,
      time: new Date().toISOString(),
    };

    setMessages((current) => [...current, userMessage]);
    setText("");
    setStickerOpen(false);
    setBusy(true);
    shouldAutoFollow.current = true;
    scrollToLatest(true);

    try {
      const response = await sendMessage(
        [...messages, userMessage],
        profile,
        lifetimeServerId,
        currentLocation,
      );
      const persistedUserMessage: Message = {
        ...userMessage,
        id: response.userMessageId ? String(response.userMessageId) : userMessage.id,
        time: response.userMessageTime || userMessage.time,
        clientMessageId: userMessage.id,
      };
      const peraiaMessage: Message = {
        id: response.assistantMessageId ? String(response.assistantMessageId) : nextLocalId("p"),
        role: "peraia",
        text: response.reply,
        time: response.assistantMessageTime || new Date().toISOString(),
        emotion: response.userEmotion,
        provider: response.provider,
        mood:
          response.userEmotion === "happy" || response.userEmotion === "excited"
            ? "happy"
            : "supportive",
      };

      setMessages((current) => mergeMessages(current, [persistedUserMessage, peraiaMessage]));
      setLifetimeServerId((current) => current || response.conversationId);
      scrollToLatest(true);

      if (response.conversationId) {
        const refreshDeliveredMessages = async () => {
          try {
            const remote = await getConversationMessages(response.conversationId as string);
            setMessages((current) => mergeMessages(current, remote));
            setLifetimeServerId(response.conversationId);
            if (shouldAutoFollow.current) scrollToLatest(true);
          } catch {}
        };
        setTimeout(refreshDeliveredMessages, 1200);
        setTimeout(refreshDeliveredMessages, 4000);
      }
    } catch (error) {
      setMessages((current) =>
        mergeMessages(current, [
          {
            id: nextLocalId("e"),
            role: "peraia",
            text:
              error instanceof Error
                ? error.message
                : "I couldn't send that message. Please try again.",
            time: new Date().toISOString(),
            mood: "supportive",
          },
        ]),
      );
      scrollToLatest(true);
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  }

  function save(message: Message) {
    localCounter += 1;
    setSaved((current) => [
      {
        id: `${message.id}-${Date.now()}-${localCounter}`,
        text: message.text,
        label: message.role === "user" ? "Your message" : "Peraia",
        savedAt: new Date().toISOString(),
      },
      ...current,
    ]);
    Alert.alert("Saved", "Added to your saved moments.");
  }

  function insertSticker(sticker: string) {
    setText((current) => `${current}${current ? " " : ""}${sticker}`);
  }

  return (
    <>
      <View style={styles.container}>
        <TopBar
          subtitle={busy ? "Peraia is thinking…" : "Your space to talk freely"}
          rightContent={
            <View style={styles.topActions}>
              <Pressable onPress={() => setFeatureSheet("video")} style={styles.topIconBtn} accessibilityRole="button" accessibilityLabel="Video call">
                <PeraiaSvgIcon name="video" size={18} color={COLORS.periwinkle} />
              </Pressable>
              <Pressable onPress={() => setFeatureSheet("audio")} style={styles.topIconBtn} accessibilityRole="button" accessibilityLabel="Audio call">
                <PeraiaSvgIcon name="phone" size={18} color={COLORS.periwinkle} />
              </Pressable>
              <Pressable onPress={() => setAccountOpen(true)} style={styles.topIconBtn} accessibilityRole="button" accessibilityLabel="Account">
                <Text style={styles.avatar}>{(profile.name || "P").slice(0, 1).toUpperCase()}</Text>
              </Pressable>
            </View>
          }
        />

        <KeyboardAvoidingView
          style={styles.chatArea}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          keyboardVerticalOffset={Platform.OS === "ios" ? Math.round(insets.top) : 0}
        >
          <View style={styles.messageViewport}>
            <ScrollView
              ref={scroll}
              style={styles.messageList}
              contentContainerStyle={styles.messageContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
              scrollEventThrottle={16}
              onScroll={handleScroll}
              onScrollBeginDrag={() => {
                userDragging.current = true;
              }}
              onScrollEndDrag={() => {
                userDragging.current = false;
              }}
              onMomentumScrollEnd={() => {
                userDragging.current = false;
              }}
              onContentSizeChange={() => {
                if (shouldAutoFollow.current) scrollToLatest(false);
              }}
            >
            {viewMessages.map((message, index) => {
              const currentGroup = getMessageDateGroup(message.time);
              const previousGroup = index > 0 ? getMessageDateGroup(viewMessages[index - 1].time) : null;
              const showDateSeparator = !previousGroup || previousGroup.key !== currentGroup.key;
              const aiHasResponded = message.role === "user" && hasAiReplyAfter(viewMessages, index);
              const showPendingTick = message.id === firstUserMessageWithoutReply;

              return (
                <React.Fragment key={message.id}>
                  {showDateSeparator && (
                    <View style={styles.dateSeparatorWrap}>
                      <View style={styles.dateSeparator}>
                        <Text style={styles.dateSeparatorText}>{currentGroup.label}</Text>
                      </View>
                    </View>
                  )}

                  <View style={[styles.row, message.role === "user" ? styles.userRow : styles.aiRow]}>
                    <View style={styles.block}>
                      <View style={[styles.bubble, message.role === "user" ? styles.userBubble : styles.aiBubble]}>
                        <View style={styles.msgContainer}>
                          {renderMessageText(message.text, [styles.msg, message.role === "user" && styles.userMsg])}
                        </View>
                        <View style={styles.messageMetaRow}>
                          <Text style={[styles.time, message.role === "user" && styles.userTime]}>
                            {formatMessageTime(message.time)}
                            {message.provider ? ` · ${message.provider}` : ""}
                          </Text>
                          {message.role === "user" && (
                            <PeraiaSvgIcon
                              name="doubleCheck"
                              size={16}
                              color={aiHasResponded && !showPendingTick ? COLORS.blueGlow : "rgba(255,255,255,.58)"}
                              strokeWidth={2.05}
                            />
                          )}
                        </View>
                      </View>

                      <View style={styles.actions}>
                        {message.role === "user" && (
                          <Pressable onPress={() => setText(message.text)} accessibilityRole="button" accessibilityLabel="Edit message">
                            <Text style={styles.action}>Edit</Text>
                          </Pressable>
                        )}
                        <Pressable onPress={() => save(message)} accessibilityRole="button" accessibilityLabel="Save message">
                          <Text style={styles.action}>Save</Text>
                        </Pressable>
                      </View>
                    </View>
                  </View>
                </React.Fragment>
              );
            })}

            {busy && (
              <View style={styles.aiRow}>
                <View style={[styles.bubble, styles.aiBubble, styles.thinkingBubble]}>
                  <Animated.Text style={[styles.dots, { opacity: pulse }]}>•••</Animated.Text>
                </View>
              </View>
            )}
            </ScrollView>
          </View>

          {!atBottom && (
            <Pressable onPress={() => scrollToLatest(true)} style={[styles.scrollLatest, { bottom: composerHeight + 10 }]} accessibilityRole="button" accessibilityLabel="Jump to latest message">
              <PeraiaSvgIcon name="chevronDown" size={20} color="#fff" strokeWidth={2.4} />
            </Pressable>
          )}

          <View
            style={styles.composerLayer}
            onLayout={(event) => {
              const height = Math.ceil(event.nativeEvent.layout.height);
              if (height > 0) setComposerHeight((current) => (current === height ? current : height));
            }}
          >
            {stickerOpen && (
              <View style={styles.stickerPanel}>
                {STICKERS.map((sticker) => (
                  <Pressable key={sticker} onPress={() => insertSticker(sticker)} style={styles.stickerItem} accessibilityLabel={`Insert ${sticker}`}>
                    <Text style={styles.stickerText}>{sticker}</Text>
                  </Pressable>
                ))}
              </View>
            )}

            <View style={styles.composerSurface}>
              <View style={styles.composerRow}>
                <Pressable onPress={() => Alert.alert("Attachments", "Peraia attachments are not connected in this build yet.")} style={styles.toolButton} accessibilityRole="button" accessibilityLabel="Attach">
                  <PeraiaSvgIcon name="plus" size={22} color={COLORS.text} strokeWidth={2.25} />
                </Pressable>

                <View style={styles.inputShell}>
                  <TextInput
                    value={text}
                    onChangeText={(value) => {
                      setText(value);
                      if (stickerOpen) setStickerOpen(false);
                    }}
                    placeholder="Say whatever is on your mind…"
                    placeholderTextColor="#9EA5BA"
                    style={[styles.input, { height: inputContentHeight }]}
                    multiline
                    maxLength={1800}
                    returnKeyType="default"
                    blurOnSubmit={false}
                    textAlignVertical="center"
                    onContentSizeChange={(event) => {
                      const h = Math.min(112, Math.max(44, Math.ceil(event.nativeEvent.contentSize.height)));
                      setInputContentHeight(h);
                    }}
                    onFocus={() => {
                      if (shouldAutoFollow.current) setTimeout(() => scrollToLatest(true), 60);
                    }}
                    accessibilityLabel="Message input"
                  />

                  <Pressable onPress={() => setStickerOpen((current) => !current)} style={styles.stickerButton} accessibilityRole="button" accessibilityLabel="Open stickers and emoji">
                    <PeraiaSvgIcon name="smile" size={20} color={COLORS.textMuted} strokeWidth={1.9} />
                  </Pressable>
                </View>

                {!hasText && (
                  <View style={styles.cameraSlot}>
                    <Pressable onPress={() => Alert.alert("Camera", "Camera capture is not connected in this build yet.")} style={styles.utilityButton} accessibilityRole="button" accessibilityLabel="Open camera">
                      <PeraiaSvgIcon name="camera" size={22} color={COLORS.text} strokeWidth={2.05} />
                    </Pressable>
                  </View>
                )}

                <View style={styles.primaryActionSlot}>
                  <Pressable
                    onPress={() => {
                      if (hasText) {
                        void submit();
                      } else {
                        Alert.alert("Voice message", "Voice recording is not connected in this build yet.");
                      }
                    }}
                    onPressIn={() => {
                      Animated.spring(pressScale, { toValue: 0.92, useNativeDriver: true, speed: 45, bounciness: 0 }).start();
                    }}
                    onPressOut={() => {
                      Animated.spring(pressScale, { toValue: 1, useNativeDriver: true, speed: 45, bounciness: 0 }).start();
                    }}
                    disabled={busy}
                    style={styles.primaryAction}
                    accessibilityRole="button"
                    accessibilityLabel={hasText ? "Send message" : "Record voice message"}
                  >
                    <Animated.View
                      style={[
                        styles.actionIcon,
                        {
                          opacity: actionProgress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
                          transform: [{ scale: Animated.multiply(actionProgress.interpolate({ inputRange: [0, 1], outputRange: [1, 0.72] }), pressScale) }],
                        },
                      ]}
                      pointerEvents={hasText ? "none" : "auto"}
                    >
                      <PeraiaSvgIcon name="mic" size={22} color={COLORS.periwinkle} strokeWidth={2.05} />
                    </Animated.View>
                    <Animated.View
                      style={[
                        styles.actionIcon,
                        {
                          opacity: actionProgress,
                          transform: [{ scale: Animated.multiply(actionProgress.interpolate({ inputRange: [0, 1], outputRange: [0.72, 1] }), pressScale) }],
                        },
                      ]}
                      pointerEvents={hasText ? "auto" : "none"}
                    >
                      <View style={styles.sendCircle}>
                        <PeraiaSvgIcon name="send" size={22} color="#fff" />
                      </View>
                    </Animated.View>
                  </Pressable>
                </View>
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>

      {featureSheet && (
        <View style={styles.overlay}>
          <Pressable style={styles.backdrop} onPress={() => setFeatureSheet(null)} />
          <View style={styles.featureSheet}>
            <View style={styles.featureHeader}>
              <Pressable onPress={() => setFeatureSheet(null)} style={styles.backButton} accessibilityRole="button" accessibilityLabel="Back">
                <PeraiaSvgIcon name="back" size={22} color={COLORS.text} />
              </Pressable>
              <Text style={styles.featureTitle}>{featureSheet === "video" ? "Video call" : "Audio call"}</Text>
              <View style={styles.headerSpacer} />
            </View>
            <View style={styles.featureIconWrap}>
              <PeraiaSvgIcon name={featureSheet === "video" ? "video" : "phone"} size={34} color={COLORS.periwinkle} strokeWidth={2} />
            </View>
            <Text style={styles.featureHeadline}>Under development</Text>
            <Text style={styles.featureCopy}>
              {featureSheet === "video"
                ? "Peraia video calling is being prepared for a future release."
                : "Peraia audio calling is being prepared for a future release."}
            </Text>
          </View>
        </View>
      )}

      {accountOpen && (
        <View style={styles.overlay}>
          <Pressable style={styles.backdrop} onPress={() => setAccountOpen(false)} />
          <View style={styles.account}>
            <View style={styles.bigAvatar}>
              <Text style={styles.bigAvatarText}>{(profile.name || "P").slice(0, 1).toUpperCase()}</Text>
            </View>
            <Text style={styles.name}>{profile.name || "Peraia user"}</Text>
            <Text style={styles.email}>{email}</Text>
            <Text style={styles.info}>Style: {profile.communicationStyle}</Text>
            <Text style={styles.info}>Interests: {profile.interests.join(" · ") || "Not set"}</Text>
            <Pressable onPress={() => { setAccountOpen(false); onOpenMemory(); }} style={styles.secondaryBtn}>
              <Text style={styles.secondaryText}>What Peraia remembers</Text>
            </Pressable>
            <Pressable onPress={() => { setAccountOpen(false); onOpenSettings(); }} style={styles.secondaryBtn}>
              <Text style={styles.secondaryText}>Privacy & settings</Text>
            </Pressable>
            <Pressable onPress={async () => { setAccountOpen(false); await onLogout(); }} style={styles.logout}>
              <Text style={styles.logoutText}>Sign out</Text>
            </Pressable>
          </View>
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topActions: { flexDirection: "row", gap: 7 },
  topIconBtn: {
    width: 35,
    height: 35,
    borderRadius: 18,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,.9)",
  },
  avatar: { color: COLORS.periwinkle, fontSize: 12, fontWeight: "900" },
  chatArea: { flex: 1, position: "relative" },
  messageViewport: { flex: 1 },
  messageList: { flex: 1 },
  messageContent: { paddingTop: 6, paddingHorizontal: 1, paddingBottom: 8, gap: 9 },
  dateSeparatorWrap: { alignItems: "center", justifyContent: "center", paddingVertical: 7 },
  dateSeparator: {
    minWidth: 82,
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,.78)",
    borderWidth: 1,
    borderColor: "rgba(99,102,241,.08)",
    ...SHADOW.soft,
  },
  dateSeparatorText: { color: COLORS.textMuted, fontSize: 9.5, lineHeight: 12, fontWeight: "800", textAlign: "center" },
  row: { width: "100%", flexDirection: "row" },
  aiRow: { justifyContent: "flex-start" },
  userRow: { justifyContent: "flex-end" },
  block: { maxWidth: "89%" },
  bubble: { paddingHorizontal: 15, paddingVertical: 12, borderRadius: 20 },
  aiBubble: {
    backgroundColor: "rgba(255,255,255,.95)",
    borderTopLeftRadius: 7,
    borderWidth: 1,
    borderColor: "rgba(99,102,241,.09)",
    ...SHADOW.soft,
  },
  userBubble: { backgroundColor: COLORS.periwinkle, borderTopRightRadius: 7 },
  msgContainer: { flexShrink: 1, width: "100%" },
  msg: { color: COLORS.text, fontSize: 13, lineHeight: 19 },
  userMsg: { color: "#fff" },
  messageMetaRow: { marginTop: 6, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 7 },
  time: { color: "#9EA5BA", fontSize: 8, flexShrink: 1 },
  userTime: { color: "rgba(255,255,255,.68)" },
  actions: { flexDirection: "row", gap: 10, justifyContent: "flex-end", marginTop: 4 },
  action: { fontSize: 9, color: COLORS.textMuted, fontWeight: "800" },
  thinkingBubble: { minWidth: 58 },
  dots: { color: COLORS.periwinkle, fontSize: 18, letterSpacing: 3 },
  scrollLatest: {
    position: "absolute",
    right: 14,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.periwinkle,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 18,
    ...SHADOW.soft,
  },
  composerLayer: {
    paddingTop: 4,
    paddingBottom: 2,
    paddingHorizontal: 1,
    zIndex: 25,
  },
  composerSurface: {
    borderRadius: 25,
    backgroundColor: "rgba(255,255,255,.985)",
    borderWidth: 1,
    borderColor: "rgba(99,102,241,.08)",
    paddingHorizontal: 7,
    paddingVertical: 5,
    marginBottom: 0,
    ...SHADOW.soft,
  },
  composerRow: { flexDirection: "row", alignItems: "center", minHeight: 50, gap: 7 },
  toolButton: { width: 40, height: 44, alignItems: "center", justifyContent: "center" },
  inputShell: {
    flex: 1,
    minHeight: 46,
    maxHeight: 124,
    borderRadius: 23,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "rgba(24,32,65,.10)",
    flexDirection: "row",
    alignItems: "center",
  },
  input: { flex: 1, color: COLORS.text, fontSize: 14, minHeight: 44, maxHeight: 112, paddingHorizontal: 14, paddingVertical: 10 },
  stickerButton: { width: 42, height: 42, alignItems: "center", justifyContent: "center" },
  cameraSlot: { width: 40, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  utilityButton: { width: 40, height: 44, alignItems: "center", justifyContent: "center" },
  primaryActionSlot: { width: 47, height: 47, alignItems: "center", justifyContent: "center" },
  primaryAction: {
    width: 47,
    height: 47,
    borderRadius: 24,
    backgroundColor: COLORS.periwinkleSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  actionIcon: { position: "absolute", alignItems: "center", justifyContent: "center" },
  sendCircle: {
    width: 47,
    height: 47,
    borderRadius: 24,
    backgroundColor: COLORS.periwinkle,
    alignItems: "center",
    justifyContent: "center",
    ...SHADOW.soft,
  },
  stickerPanel: {
    alignSelf: "flex-end",
    marginBottom: 9,
    marginRight: 5,
    width: 265,
    borderRadius: 21,
    padding: 9,
    flexDirection: "row",
    flexWrap: "wrap",
    backgroundColor: "rgba(255,255,255,.985)",
    borderWidth: 1,
    borderColor: "rgba(99,102,241,.09)",
    ...SHADOW.strong,
  },
  stickerItem: { width: 40, height: 40, alignItems: "center", justifyContent: "center", borderRadius: 16 },
  stickerText: { fontSize: 23 },
  overlay: { position: "absolute", top: 0, bottom: 0, left: 0, right: 0, zIndex: 30, justifyContent: "flex-end" },
  backdrop: { position: "absolute", top: 0, bottom: 0, left: 0, right: 0, backgroundColor: "rgba(17,20,33,.34)" },
  featureSheet: { backgroundColor: "#fff", borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 22, alignItems: "center" },
  featureHeader: { width: "100%", flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 26 },
  backButton: { width: 38, height: 38, borderRadius: 19, backgroundColor: COLORS.periwinkleSoft, alignItems: "center", justifyContent: "center" },
  headerSpacer: { width: 38 },
  featureTitle: { color: COLORS.text, fontSize: 17, fontWeight: "900" },
  featureIconWrap: { width: 74, height: 74, borderRadius: 37, backgroundColor: COLORS.periwinkleSoft, alignItems: "center", justifyContent: "center", marginBottom: 16 },
  featureHeadline: { color: COLORS.text, fontSize: 21, fontWeight: "900" },
  featureCopy: { color: COLORS.textMuted, fontSize: 12, lineHeight: 18, textAlign: "center", marginTop: 8, maxWidth: 290 },
  account: { backgroundColor: "#fff", padding: 22, borderTopLeftRadius: 28, borderTopRightRadius: 28, alignItems: "center" },
  bigAvatar: { width: 70, height: 70, borderRadius: 35, backgroundColor: COLORS.periwinkleSoft, alignItems: "center", justifyContent: "center" },
  bigAvatarText: { color: COLORS.periwinkle, fontSize: 28, fontWeight: "900" },
  name: { fontSize: 20, fontWeight: "900", color: COLORS.text, marginTop: 10 },
  email: { fontSize: 11, color: COLORS.textMuted, marginTop: 3 },
  info: { alignSelf: "stretch", fontSize: 12, color: COLORS.text, marginTop: 9 },
  secondaryBtn: { alignSelf: "stretch", padding: 12, borderRadius: 15, backgroundColor: COLORS.periwinkleSoft, marginTop: 9 },
  secondaryText: { color: COLORS.periwinkle, fontWeight: "900", textAlign: "center", fontSize: 11 },
  logout: { alignSelf: "stretch", padding: 12, borderRadius: 15, backgroundColor: COLORS.coralSoft, marginTop: 9 },
  logoutText: { color: COLORS.danger, fontWeight: "900", fontSize: 11, textAlign: "center" },
});
