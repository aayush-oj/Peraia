import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { GlassCard } from "../components/GlassCard";
import { LiquidBackdrop } from "../components/LiquidBackdrop";
import { COLORS, RADII, SHADOW } from "../theme/colors";
import { saveOnboardingDraft } from "../services/api";
import type { UserProfile } from "../types";

const LANGUAGES = ["English", "Nepali", "Romanized Nepali", "Hindi", "Bengali"];
const INTERESTS = ["Music", "Technology", "Study", "Games", "Movies", "Fitness", "Travel", "Books", "Coding", "Sports"];
const STYLES = ["Soft & calm", "Casual & friendly", "Playful & expressive", "Focused & practical"];
const GOALS = ["Someone to talk to", "Help me think things through", "Motivation & routines", "A mix of everything"];
const LIFE_STAGES = ["Student", "Working", "Building a business", "Exploring my next step", "Prefer not to say"];

export function OnboardingScreen({
  initialProfile,
  onDone,
}: {
  initialProfile: UserProfile;
  onDone: (profile: UserProfile) => Promise<void>;
}) {
  const [step, setStep] = useState(1);
  const [profile, setProfile] = useState<UserProfile>(initialProfile);
  const [busy, setBusy] = useState(false);
  const [draftError, setDraftError] = useState("");

  const update = (patch: Partial<UserProfile>) => setProfile((current) => ({ ...current, ...patch }));

  const saveDraft = async (nextStep: number) => {
    setDraftError("");
    try {
      await saveOnboardingDraft(nextStep, profile);
    } catch (error) {
      // Draft persistence is best-effort; the final save remains authoritative.
      setDraftError(error instanceof Error ? error.message : "Draft could not be saved locally.");
    }
  };

  const next = async () => {
    if (!canContinue()) return;
    setBusy(true);
    try {
      if (step < 4) {
        const nextStep = step + 1;
        await saveDraft(nextStep);
        setStep(nextStep);
      } else {
        await onDone(profile);
      }
    } finally {
      setBusy(false);
    }
  };

  const canContinue = () => {
    if (step === 1) return profile.name.trim().length >= 2;
    if (step === 2) return profile.interests.length > 0;
    if (step === 3) return Boolean(profile.communicationStyle);
    return Boolean(profile.companionshipGoals);
  };

  const toggleInterest = (interest: string) => {
    update({
      interests: profile.interests.includes(interest)
        ? profile.interests.filter((item) => item !== interest)
        : [...profile.interests, interest],
    });
  };

  return (
    <LiquidBackdrop>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.head}>
          <View>
            <Text style={styles.kicker}>A little about you</Text>
            <Text style={styles.progress}>{step}/4</Text>
          </View>
          <View style={styles.logo}><Text style={styles.logoText}>P</Text></View>
        </View>

        <View style={styles.track}><View style={[styles.fill, { width: `${step * 25}%` }]} /></View>

        <GlassCard strong style={styles.card}>
          <Text style={styles.eyebrow}>PERSONALIZATION SETUP</Text>
          <Text style={styles.title}>{titles[step]}</Text>
          <Text style={styles.desc}>{descriptions[step]}</Text>

          {step === 1 && (
            <>
              <Text style={styles.label}>Your name or nickname</Text>
              <TextInput value={profile.name} onChangeText={(name) => update({ name })} placeholder="e.g. Alex" placeholderTextColor="#A4A9BE" style={styles.input} />
              <Text style={styles.label}>Preferred language</Text>
              <View style={styles.chips}>{LANGUAGES.map((item) => <Chip key={item} label={item} selected={profile.language === item} onPress={() => update({ language: item })} />)}</View>
              <Text style={styles.label}>Life stage</Text>
              <View style={styles.chips}>{LIFE_STAGES.map((item) => <Chip key={item} label={item} selected={profile.personalization.lifeStage === item} onPress={() => update({ personalization: { ...profile.personalization, lifeStage: item } })} />)}</View>
              <Text style={styles.label}>What do you do?</Text>
              <TextInput value={profile.personalization.occupation} onChangeText={(occupation) => update({ personalization: { ...profile.personalization, occupation } })} placeholder="e.g. student, developer, designer" placeholderTextColor="#A4A9BE" style={styles.input} />
            </>
          )}

          {step === 2 && (
            <>
              <Text style={styles.label}>Pick the things you would enjoy talking about</Text>
              <View style={styles.chips}>{INTERESTS.map((item) => <Chip key={item} label={item} selected={profile.interests.includes(item)} onPress={() => toggleInterest(item)} />)}</View>
              <Text style={styles.label}>Favorite topics</Text>
              <TextInput value={profile.personalization.favoriteTopics.join(", ")} onChangeText={(value) => update({ personalization: { ...profile.personalization, favoriteTopics: value.split(",").map((x) => x.trim()).filter(Boolean).slice(0, 8) } })} placeholder="e.g. AI, football, movies, startups" placeholderTextColor="#A4A9BE" style={styles.input} />
            </>
          )}

          {step === 3 && (
            <View style={styles.stack}>
              {STYLES.map((style) => <Option key={style} label={style} selected={profile.communicationStyle === style} onPress={() => update({ communicationStyle: style })} />)}
              <Text style={styles.label}>Anything Peraia should know about you?</Text>
              <TextInput value={profile.personalization.about} onChangeText={(about) => update({ personalization: { ...profile.personalization, about } })} placeholder="Optional — personality, routines, things you value..." placeholderTextColor="#A4A9BE" multiline style={[styles.input, styles.multiline]} />
            </View>
          )}

          {step === 4 && (
            <View style={styles.stack}>
              {GOALS.map((goal) => <Option key={goal} label={goal} selected={profile.companionshipGoals === goal} onPress={() => update({ companionshipGoals: goal })} />)}
            </View>
          )}

          {!!draftError && <Text style={styles.draftError}>Draft save: {draftError}</Text>}

          <View style={styles.actions}>
            {step > 1 ? <Pressable onPress={() => setStep((current) => current - 1)} style={styles.back}><Text style={styles.backText}>Back</Text></Pressable> : <View style={{ width: 78 }} />}
            <Pressable onPress={next} disabled={busy || !canContinue()} style={[styles.next, (busy || !canContinue()) && { opacity: 0.45 }]}>
              <Text style={styles.nextText}>{busy ? "Saving…" : step === 4 ? "Meet Peraia" : "Continue"}</Text>
            </Pressable>
          </View>
        </GlassCard>
      </ScrollView>
    </LiquidBackdrop>
  );
}

const titles = ["", "What should I call you?", "What do you naturally enjoy?", "How should I talk with you?", "What would you like from Peraia?"];
const descriptions = ["", "Tell me the basics so Peraia can address you naturally.", "Your interests help Peraia become more curious and relevant.", "Choose the conversation style that feels most like you.", "This gives Peraia a clear reason to listen, ask questions, and help."];

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} style={[styles.chip, selected && styles.chipSelected]}><Text style={[styles.chipText, selected && styles.chipTextSelected]}>{selected ? "✓ " : ""}{label}</Text></Pressable>;
}

function Option({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} style={[styles.option, selected && styles.optionSelected]}><View style={[styles.radio, selected && styles.radioSelected]}>{selected && <View style={styles.dot} />}</View><Text style={[styles.optionText, selected && styles.optionTextSelected]}>{label}</Text></Pressable>;
}

const styles = StyleSheet.create({
  content:{flexGrow:1,padding:18,paddingTop:30,paddingBottom:24},
  head:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",marginBottom:12},
  kicker:{color:COLORS.periwinkle,fontSize:10,fontWeight:"900",letterSpacing:1},
  progress:{color:COLORS.text,fontSize:22,fontWeight:"900"},
  logo:{width:45,height:45,borderRadius:15,backgroundColor:COLORS.periwinkle,alignItems:"center",justifyContent:"center",...SHADOW.soft},
  logoText:{color:"#fff",fontSize:20,fontWeight:"900"},
  track:{height:6,borderRadius:999,backgroundColor:"rgba(99,102,241,.08)",overflow:"hidden",marginBottom:15},
  fill:{height:"100%",backgroundColor:COLORS.periwinkle},
  card:{borderRadius:RADII.xl,padding:19},
  eyebrow:{color:COLORS.textFaint,fontSize:9,fontWeight:"900",letterSpacing:1.2},
  title:{color:COLORS.text,fontSize:25,lineHeight:31,fontWeight:"900",marginTop:7},
  desc:{color:COLORS.textMuted,fontSize:12,lineHeight:18,marginTop:7,marginBottom:19},
  label:{color:COLORS.text,fontSize:11,fontWeight:"800",marginBottom:8,marginTop:7},
  input:{minHeight:50,borderRadius:15,paddingHorizontal:13,backgroundColor:"rgba(248,249,253,.96)",borderWidth:1,borderColor:COLORS.line,color:COLORS.text,fontSize:13,marginBottom:10},
  multiline:{minHeight:82,paddingTop:12,textAlignVertical:"top"},
  chips:{flexDirection:"row",flexWrap:"wrap",gap:8},
  chip:{paddingHorizontal:12,minHeight:37,borderRadius:999,alignItems:"center",justifyContent:"center",backgroundColor:"rgba(248,249,253,.96)",borderWidth:1,borderColor:COLORS.line},
  chipSelected:{backgroundColor:COLORS.periwinkleSoft,borderColor:"rgba(99,102,241,.25)"},
  chipText:{color:COLORS.textMuted,fontSize:11,fontWeight:"800"},
  chipTextSelected:{color:COLORS.periwinkle},
  stack:{gap:10},
  option:{flexDirection:"row",alignItems:"center",minHeight:54,paddingHorizontal:14,borderRadius:16,backgroundColor:"rgba(248,249,253,.92)",borderWidth:1,borderColor:COLORS.line},
  optionSelected:{backgroundColor:COLORS.periwinkleSoft,borderColor:"rgba(99,102,241,.24)"},
  radio:{width:20,height:20,borderRadius:10,borderWidth:1.5,borderColor:"#A8AEC0",alignItems:"center",justifyContent:"center",marginRight:11},
  radioSelected:{borderColor:COLORS.periwinkle},
  dot:{width:10,height:10,borderRadius:5,backgroundColor:COLORS.periwinkle},
  optionText:{color:COLORS.text,fontSize:12,fontWeight:"800"},
  optionTextSelected:{color:COLORS.periwinkle},
  actions:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",marginTop:24},
  back:{minWidth:78,minHeight:48,borderRadius:15,alignItems:"center",justifyContent:"center",backgroundColor:"rgba(99,102,241,.06)"},
  backText:{color:COLORS.textMuted,fontSize:12,fontWeight:"800"},
  next:{flex:1,marginLeft:10,minHeight:48,borderRadius:15,alignItems:"center",justifyContent:"center",backgroundColor:COLORS.periwinkle,...SHADOW.soft},
  nextText:{color:"#fff",fontSize:12,fontWeight:"900"},
  draftError:{color:COLORS.danger,fontSize:9,lineHeight:14,marginTop:8},
});
