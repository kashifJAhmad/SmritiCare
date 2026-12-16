import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";
import MaterialIcons from "react-native-vector-icons/MaterialIcons";

import {
  getLocalCognitiveScores,
  getLocalGameResults,
  LocalCognitiveScore,
  LocalGameResult,
} from "../../database/repositories/gameRepository";
import { syncManager } from "../../services/syncManager";
import { API_BASE_URL } from "../../constants/api";
import { getToken } from "../../services/authStorage";
import { apiFetch } from "../../services/offlineApi";

type CognitiveScoreScreenProps = {
  userId?: string;
  onBack?: () => void;
  onMemoryGame?: () => void;
  onFamilyPhotos?: () => void;
  onStartExercise?: () => void;
};

const COLORS = {
  background: "#FBF9F1",
  surface: "#FFFFFF",
  surfaceLow: "#F1F0E7",
  track: "#E3E8E0",
  primary: "#3F6F45",
  primaryDark: "#315A36",
  primarySoft: "#E7EFE3",
  secondary: "#8A6040",
  secondarySoft: "#F3E8DD",
  text: "#1B1C17",
  textSecondary: "#565A52",
  outline: "#72766D",
  outlineVariant: "#CDD2C8",
  error: "#9B3F32",
};

const GAMES = [
  { id: "guess-food", title: "Guess the Food", maxScore: 500 },
  { id: "traditional-dress", title: "Traditional Dress Match", maxScore: 500 },
  { id: "festival-memory", title: "Festival Memory", maxScore: 500 },
  { id: "belongs-together", title: "What Belongs Together?", maxScore: 500 },
  { id: "spot-difference", title: "Spot the Difference", maxScore: 500 },
  { id: "odd-one-out", title: "Odd One Out", maxScore: 500 },
  { id: "color-sequence", title: "Color Sequence", maxScore: 500 },
  { id: "sound-games", title: "Sound Games", maxScore: 500 },
  { id: "what-is-missing", title: "What Is Missing?", maxScore: 500 },
  { id: "memory-match", title: "Memory Match", maxScore: 1000 },
];

function normalizeGameName(name: string) {
  return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function clampPercent(value: number) {
  return Math.max(0, Math.min(100, value));
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function ProgressTrack({ value, label, compact = false }: { value: number; label: string; compact?: boolean }) {
  const progress = clampPercent(value);
  return (
    <View
      style={[styles.progressTrack, compact && styles.progressTrackCompact]}
      accessible
      accessibilityLabel={`${label}: ${Math.round(progress)} percent`}
    >
      <View style={[styles.progressFill, { width: `${progress}%` }]} />
    </View>
  );
}

function PracticeScoreRow({ item, index, total }: { item: LocalCognitiveScore; index: number; total: number }) {
  const score = clampPercent(Number(item.score) || 0);
  return (
    <View style={styles.practiceRow}>
      <View style={styles.practiceRowTop}>
        <View style={styles.practiceDateWrap}>
          <View style={[styles.practiceDot, index === total - 1 && styles.practiceDotLatest]} />
          <Text style={styles.practiceDate}>{formatDate(item.recordedAt)}</Text>
          {index === total - 1 ? <Text style={styles.latestTag}>LATEST</Text> : null}
        </View>
        <Text style={styles.practiceScore}>{score}<Text style={styles.practiceScoreUnit}> / 100</Text></Text>
      </View>
      <ProgressTrack value={score} label={`Practice score on ${formatDate(item.recordedAt)}`} compact />
    </View>
  );
}

export default function CognitiveScoreScreen({
  userId,
  onBack,
  onMemoryGame,
  onFamilyPhotos,
  onStartExercise,
}: CognitiveScoreScreenProps) {
  const [scoresList, setScoresList] = useState<LocalCognitiveScore[]>([]);
  const [gameResults, setGameResults] = useState<LocalGameResult[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [caregiverAssessments, setCaregiverAssessments] = useState<Array<{ id: string; score: number | null; category: string; notes: string | null; reason: string; recordedAt: string }>>([]);

  const recentScores = useMemo(
    () => scoresList.slice(0, 6).reverse(),
    [scoresList],
  );
  const latestScore = scoresList[0] ? clampPercent(Number(scoresList[0].score) || 0) : null;

  const gameProgress = useMemo(() => GAMES.map((game) => {
    const results = gameResults.filter((result) => normalizeGameName(result.gameName || "") === game.id);
    const bestScore = results.reduce<number | null>(
      (best, result) => best === null ? result.score : Math.max(best, result.score),
      null,
    );
    return {
      ...game,
      plays: results.length,
      bestScore,
      latest: results[0] ?? null,
      progress: bestScore === null ? 0 : clampPercent((bestScore / game.maxScore) * 100),
    };
  }), [gameResults]);

  const playedGameCount = gameProgress.filter((game) => game.plays > 0).length;

  useEffect(() => {
    let active = true;
    const targetUserId = userId || "patient_local";

    const loadScores = async (showLoading: boolean) => {
      if (showLoading && active) setIsLoading(true);
      try {
        const [scores, results] = await Promise.all([
          getLocalCognitiveScores(targetUserId),
          getLocalGameResults(targetUserId),
        ]);
        if (!active) return;
        setScoresList(scores || []);
        setGameResults(results || []);
        const token = await getToken();
        if (token && targetUserId !== "patient_local") {
          try {
            const response = await apiFetch(`${API_BASE_URL}/api/caregiver-ecosystem/patients/${encodeURIComponent(targetUserId)}/assessments`, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } });
            const assessmentResult = await response.json();
            if (response.ok && assessmentResult.success) setCaregiverAssessments(Array.isArray(assessmentResult.assessments) ? assessmentResult.assessments : []);
          } catch { /* Assessment history is optional when offline; cached server reads remain available through apiFetch. */ }
        }
        setLoadError(null);
      } catch {
        if (active) setLoadError("Saved practice history could not be loaded. Please try opening this page again.");
      } finally {
        if (showLoading && active) setIsLoading(false);
      }
    };

    loadScores(true).catch(() => undefined);
    syncManager.triggerSync()
      .then(() => loadScores(false))
      .catch(() => undefined);

    return () => { active = false; };
  }, [userId]);

  const openAction = (callback: (() => void) | undefined, title: string, message: string) => {
    if (callback) callback();
    else Alert.alert(title, message);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Pressable
            onPress={onBack}
            style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Go back to home"
          >
            <Ionicons name="arrow-back" size={26} color={COLORS.primary} />
            <Text style={styles.backText}>Back</Text>
          </Pressable>
          <Text style={styles.headerTitle}>Cognitive Score</Text>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.content}
        >
          <View style={styles.pageHeading}>
            <View style={styles.headingIcon}>
              <MaterialIcons name="psychology" size={28} color={COLORS.primary} />
            </View>
            <View style={styles.headingText}>
              <Text style={styles.pageTitle}>Your practice journey</Text>
              <Text style={styles.pageSubtitle}>A clear view of the games you have played.</Text>
            </View>
          </View>

          {loadError ? (
            <View style={styles.errorCard} accessibilityRole="alert">
              <MaterialIcons name="error-outline" size={22} color={COLORS.error} />
              <Text style={styles.errorText}>{loadError}</Text>
            </View>
          ) : null}

          {isLoading ? (
            <View style={styles.loadingCard}>
              <ActivityIndicator color={COLORS.primary} size="large" />
              <Text style={styles.loadingText}>Loading your saved practice…</Text>
            </View>
          ) : null}

          <View style={styles.heroCard}>
            <View style={styles.heroTop}>
              <View style={styles.heroTitleGroup}>
                <View style={styles.heroIcon}>
                  <MaterialIcons name="insights" size={23} color={COLORS.primary} />
                </View>
                <View>
                  <Text style={styles.heroEyebrow}>LATEST PRACTICE</Text>
                  <Text style={styles.heroTitle}>Your score</Text>
                </View>
              </View>
              <View style={styles.scorePill}>
                <MaterialIcons name="sports-esports" size={16} color={COLORS.primary} />
                <Text style={styles.scorePillText}>Game practice</Text>
              </View>
            </View>

            <View style={styles.scoreValueRow}>
              <Text style={styles.scoreValue}>{latestScore === null ? "—" : latestScore}</Text>
              <Text style={styles.scoreMaximum}>/ 100</Text>
              {latestScore !== null ? <Text style={styles.pointsLabel}>practice points</Text> : null}
            </View>

            {latestScore !== null ? (
              <ProgressTrack value={latestScore} label={`Latest practice score ${latestScore} out of 100`} />
            ) : (
              <View style={styles.emptyScoreTrack}>
                <Text style={styles.emptyScoreTrackText}>Your first completed game will appear here.</Text>
              </View>
            )}

            <View style={styles.scoreFooter}>
              <Text style={styles.scoreFooterLabel}>0</Text>
              <Text style={styles.scoreFooterDate}>
                {scoresList[0] ? `Recorded ${formatDate(scoresList[0].recordedAt)}` : "No score recorded yet"}
              </Text>
              <Text style={styles.scoreFooterLabel}>100</Text>
            </View>
          </View>

          <View style={styles.statsRow}>
            <View style={styles.statCard}>
              <View style={[styles.statIcon, styles.statIconGreen]}>
                <MaterialIcons name="event-available" size={22} color={COLORS.primary} />
              </View>
              <Text style={styles.statValue}>{scoresList.length}</Text>
              <Text style={styles.statLabel}>practice scores</Text>
            </View>
            <View style={styles.statCard}>
              <View style={[styles.statIcon, styles.statIconPeach]}>
                <MaterialIcons name="extension" size={22} color={COLORS.secondary} />
              </View>
              <Text style={styles.statValue}>{playedGameCount} of {GAMES.length}</Text>
              <Text style={styles.statLabel}>games tried</Text>
            </View>
          </View>

          <View style={styles.explanationCard}>
            <View style={styles.explanationHeader}>
              <MaterialIcons name="info-outline" size={23} color={COLORS.primary} />
              <Text style={styles.explanationTitle}>How to read this</Text>
            </View>
            <Text style={styles.explanationText}>
              The score records points from completed games. It is not a medical test, diagnosis, or dementia stage. Scores can change with the activity, tiredness, or distractions.
            </Text>
            <View style={styles.tipRow}>
              <MaterialIcons name="lightbulb-outline" size={20} color={COLORS.secondary} />
              <Text style={styles.tipText}>For a useful comparison, try the same game again when you feel rested. There is no level you need to reach.</Text>
            </View>
          </View>

          {caregiverAssessments.length > 0 ? <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}><View><Text style={styles.sectionTitle}>Caregiver assessments</Text><Text style={styles.sectionSubtitle}>Separate from your game-generated scores.</Text></View><View style={styles.sectionIcon}><MaterialIcons name="people-alt" size={22} color={COLORS.primary} /></View></View>
            {caregiverAssessments.map((assessment) => <View key={assessment.id} style={styles.practiceRow}><Text style={styles.practiceDate}>{assessment.category} · {formatDate(assessment.recordedAt)}</Text><Text style={styles.explanationText}>{assessment.score == null ? "No score recorded" : `Caregiver-entered score: ${assessment.score}/100`}</Text>{assessment.notes ? <Text style={styles.explanationText}>{assessment.notes}</Text> : null}<Text style={styles.explanationText}>{assessment.reason}</Text></View>)}
            <Text style={styles.tipText}>These are caregiver-entered observations, not a clinical diagnosis or validated test.</Text>
          </View> : null}

          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.sectionTitle}>Recent practice</Text>
                <Text style={styles.sectionSubtitle}>Each bar shows a saved score out of 100.</Text>
              </View>
              <View style={styles.sectionIcon}>
                <MaterialIcons name="show-chart" size={22} color={COLORS.primary} />
              </View>
            </View>

            {recentScores.length > 0 ? (
              <View style={styles.practiceList}>
                {recentScores.map((item, index) => (
                  <PracticeScoreRow key={item.id} item={item} index={index} total={recentScores.length} />
                ))}
              </View>
            ) : (
              <View style={styles.emptyState}>
                <MaterialIcons name="bar-chart" size={31} color={COLORS.outline} />
                <Text style={styles.emptyTitle}>No practice scores yet</Text>
                <Text style={styles.emptyBody}>Complete a game to start seeing your history here.</Text>
              </View>
            )}
          </View>

          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <View style={styles.gameSectionHeading}>
                <View style={styles.sectionIcon}>
                  <MaterialIcons name="sports-esports" size={22} color={COLORS.primary} />
                </View>
                <View style={styles.gameHeadingText}>
                  <Text style={styles.sectionTitle}>Progress by game</Text>
                  <Text style={styles.sectionSubtitle}>Bars use each game's own maximum score.</Text>
                </View>
              </View>
            </View>

            <View style={styles.gameList}>
              {gameProgress.map((game) => (
                <View key={game.id} style={styles.gameCard}>
                  <View style={styles.gameCardTop}>
                    <View style={[styles.gameStatusIcon, game.plays > 0 && styles.gameStatusIconPlayed]}>
                      <MaterialIcons
                        name={game.plays > 0 ? "check" : "sports-esports"}
                        size={20}
                        color={game.plays > 0 ? COLORS.primary : COLORS.outline}
                      />
                    </View>
                    <View style={styles.gameCardTitleWrap}>
                      <Text style={styles.gameTitle}>{game.title}</Text>
                      <Text style={styles.gameSessions}>
                        {game.plays > 0 ? `${game.plays} ${game.plays === 1 ? "session" : "sessions"}` : "Not played yet"}
                      </Text>
                    </View>
                    {game.bestScore !== null ? (
                      <Text style={styles.gamePercent}>{Math.round(game.progress)}%</Text>
                    ) : null}
                  </View>
                  <ProgressTrack value={game.progress} label={`${game.title} best score progress`} compact />
                  <Text style={styles.gameScoreDetail}>
                    {game.bestScore !== null
                      ? `Best ${game.bestScore} / ${game.maxScore} points${game.latest ? `  ·  latest ${game.latest.score}` : ""}`
                      : "Complete a session to see your score here."}
                  </Text>
                </View>
              ))}
            </View>
          </View>

          <View style={styles.actionsSection}>
            <Text style={styles.actionsTitle}>Choose what feels right today</Text>
            <Pressable
              onPress={() => openAction(onMemoryGame, "Memory Game", "The memory game is not available right now.")}
              style={({ pressed }) => [styles.actionCard, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="Try a memory game"
            >
              <View style={styles.actionIconGreen}>
                <MaterialIcons name="extension" size={24} color={COLORS.primary} />
              </View>
              <View style={styles.actionTextWrap}>
                <Text style={styles.actionTitle}>Try a memory game</Text>
                <Text style={styles.actionDescription}>Take your time and stop whenever you like.</Text>
              </View>
              <MaterialIcons name="chevron-right" size={27} color={COLORS.outline} />
            </Pressable>
            <Pressable
              onPress={() => openAction(onFamilyPhotos, "Family Photos", "Family photos are not available right now.")}
              style={({ pressed }) => [styles.actionCard, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="View family photos"
            >
              <View style={styles.actionIconPeach}>
                <MaterialIcons name="auto-stories" size={24} color={COLORS.secondary} />
              </View>
              <View style={styles.actionTextWrap}>
                <Text style={styles.actionTitle}>View family photos</Text>
                <Text style={styles.actionDescription}>Spend a few minutes with familiar memories.</Text>
              </View>
              <MaterialIcons name="chevron-right" size={27} color={COLORS.outline} />
            </Pressable>
            {onStartExercise ? (
              <Pressable
                onPress={onStartExercise}
                style={({ pressed }) => [styles.exerciseButton, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel="Start daily exercise"
              >
                <MaterialIcons name="play-arrow" size={24} color={COLORS.surface} />
                <Text style={styles.exerciseButtonText}>Start Daily Exercise</Text>
              </Pressable>
            ) : null}
          </View>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    minHeight: 70,
    paddingHorizontal: 16,
    backgroundColor: COLORS.background,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.outlineVariant,
    flexDirection: "row",
    alignItems: "center",
  },
  backButton: {
    minWidth: 86,
    minHeight: 48,
    paddingHorizontal: 10,
    borderRadius: 16,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  backText: { fontSize: 16, fontWeight: "800", color: COLORS.primary },
  headerTitle: { flex: 1, marginLeft: 12, fontSize: 22, lineHeight: 29, fontWeight: "800", color: COLORS.text },
  content: { width: "100%", maxWidth: 900, alignSelf: "center", paddingHorizontal: 18, paddingTop: 19, paddingBottom: 38 },
  pageHeading: { flexDirection: "row", alignItems: "center", marginBottom: 18 },
  headingIcon: { width: 54, height: 54, borderRadius: 18, backgroundColor: COLORS.primarySoft, alignItems: "center", justifyContent: "center" },
  headingText: { flex: 1, marginLeft: 13 },
  pageTitle: { fontSize: 26, lineHeight: 33, fontWeight: "900", color: COLORS.text },
  pageSubtitle: { marginTop: 2, fontSize: 15, lineHeight: 21, color: COLORS.textSecondary },
  errorCard: { marginBottom: 12, padding: 14, borderRadius: 16, backgroundColor: "#F9E8E3", flexDirection: "row", alignItems: "center", gap: 9 },
  errorText: { flex: 1, fontSize: 14, lineHeight: 20, color: COLORS.error },
  loadingCard: { minHeight: 90, marginBottom: 13, borderRadius: 18, backgroundColor: COLORS.surface, alignItems: "center", justifyContent: "center", gap: 8 },
  loadingText: { fontSize: 14, color: COLORS.textSecondary },
  heroCard: { padding: 20, borderRadius: 24, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.outlineVariant },
  heroTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  heroTitleGroup: { flexDirection: "row", alignItems: "center", flex: 1 },
  heroIcon: { width: 45, height: 45, borderRadius: 15, backgroundColor: COLORS.primarySoft, alignItems: "center", justifyContent: "center", marginRight: 11 },
  heroEyebrow: { fontSize: 11, lineHeight: 16, fontWeight: "900", letterSpacing: 0.7, color: COLORS.textSecondary },
  heroTitle: { marginTop: 1, fontSize: 19, lineHeight: 25, fontWeight: "800", color: COLORS.text },
  scorePill: { minHeight: 31, paddingHorizontal: 9, borderRadius: 16, backgroundColor: COLORS.primarySoft, flexDirection: "row", alignItems: "center", gap: 4 },
  scorePillText: { fontSize: 11, fontWeight: "800", color: COLORS.primary },
  scoreValueRow: { flexDirection: "row", alignItems: "baseline", marginTop: 16, marginBottom: 12 },
  scoreValue: { fontSize: 57, lineHeight: 66, fontWeight: "900", color: COLORS.primary },
  scoreMaximum: { marginLeft: 5, fontSize: 21, fontWeight: "700", color: COLORS.textSecondary },
  pointsLabel: { marginLeft: "auto", fontSize: 13, fontWeight: "700", color: COLORS.secondary },
  progressTrack: { height: 15, borderRadius: 8, overflow: "hidden", backgroundColor: COLORS.track },
  progressTrackCompact: { height: 10, borderRadius: 5 },
  progressFill: { height: "100%", borderRadius: 8, backgroundColor: COLORS.primary },
  emptyScoreTrack: { minHeight: 42, paddingHorizontal: 12, borderRadius: 12, backgroundColor: COLORS.surfaceLow, justifyContent: "center" },
  emptyScoreTrackText: { fontSize: 13, color: COLORS.textSecondary },
  scoreFooter: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 7 },
  scoreFooterLabel: { fontSize: 12, fontWeight: "700", color: COLORS.textSecondary },
  scoreFooterDate: { flex: 1, marginHorizontal: 8, fontSize: 12, color: COLORS.textSecondary, textAlign: "center" },
  statsRow: { flexDirection: "row", gap: 11, marginTop: 12 },
  statCard: { flex: 1, minHeight: 122, padding: 14, borderRadius: 19, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.outlineVariant },
  statIcon: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  statIconGreen: { backgroundColor: COLORS.primarySoft },
  statIconPeach: { backgroundColor: COLORS.secondarySoft },
  statValue: { marginTop: 5, fontSize: 23, lineHeight: 29, fontWeight: "900", color: COLORS.text },
  statLabel: { marginTop: 1, fontSize: 13, color: COLORS.textSecondary },
  explanationCard: { marginTop: 13, padding: 17, borderRadius: 20, backgroundColor: "#F1F5EC", borderWidth: 1, borderColor: "#D9E4D3" },
  explanationHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  explanationTitle: { fontSize: 18, lineHeight: 24, fontWeight: "900", color: COLORS.primary },
  explanationText: { marginTop: 8, fontSize: 15, lineHeight: 22, color: COLORS.textSecondary },
  tipRow: { flexDirection: "row", alignItems: "flex-start", gap: 8, marginTop: 11, paddingTop: 11, borderTopWidth: 1, borderTopColor: "#D9E4D3" },
  tipText: { flex: 1, fontSize: 14, lineHeight: 21, fontWeight: "600", color: COLORS.secondary },
  sectionCard: { marginTop: 14, padding: 17, borderRadius: 21, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.outlineVariant },
  sectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
  sectionTitle: { fontSize: 21, lineHeight: 28, fontWeight: "900", color: COLORS.text },
  sectionSubtitle: { marginTop: 2, fontSize: 13, lineHeight: 19, color: COLORS.textSecondary },
  sectionIcon: { width: 41, height: 41, borderRadius: 14, backgroundColor: COLORS.primarySoft, alignItems: "center", justifyContent: "center" },
  practiceList: { marginTop: 4 },
  practiceRow: { paddingVertical: 12, borderTopWidth: 1, borderTopColor: COLORS.outlineVariant },
  practiceRowTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  practiceDateWrap: { flexDirection: "row", alignItems: "center", gap: 7 },
  practiceDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: COLORS.outlineVariant },
  practiceDotLatest: { backgroundColor: COLORS.primary },
  practiceDate: { fontSize: 15, lineHeight: 21, fontWeight: "700", color: COLORS.text },
  latestTag: { marginLeft: 2, fontSize: 10, fontWeight: "900", letterSpacing: 0.5, color: COLORS.primary },
  practiceScore: { fontSize: 16, fontWeight: "900", color: COLORS.primary },
  practiceScoreUnit: { fontSize: 12, fontWeight: "600", color: COLORS.textSecondary },
  emptyState: { minHeight: 150, alignItems: "center", justifyContent: "center", paddingHorizontal: 12 },
  emptyTitle: { marginTop: 6, fontSize: 17, fontWeight: "800", color: COLORS.text },
  emptyBody: { marginTop: 3, fontSize: 14, lineHeight: 20, color: COLORS.textSecondary, textAlign: "center" },
  gameSectionHeading: { flexDirection: "row", alignItems: "center", flex: 1 },
  gameHeadingText: { flex: 1, marginLeft: 10 },
  gameList: { gap: 10 },
  gameCard: { padding: 13, borderRadius: 17, backgroundColor: COLORS.background, borderWidth: 1, borderColor: COLORS.outlineVariant },
  gameCardTop: { flexDirection: "row", alignItems: "center", marginBottom: 10 },
  gameStatusIcon: { width: 38, height: 38, borderRadius: 13, backgroundColor: COLORS.surfaceLow, alignItems: "center", justifyContent: "center" },
  gameStatusIconPlayed: { backgroundColor: COLORS.primarySoft },
  gameCardTitleWrap: { flex: 1, marginLeft: 10 },
  gameTitle: { fontSize: 15, lineHeight: 20, fontWeight: "800", color: COLORS.text },
  gameSessions: { marginTop: 1, fontSize: 12, color: COLORS.textSecondary },
  gamePercent: { marginLeft: 8, fontSize: 17, fontWeight: "900", color: COLORS.primary },
  gameScoreDetail: { marginTop: 6, fontSize: 12, lineHeight: 18, color: COLORS.textSecondary },
  actionsSection: { marginTop: 20 },
  actionsTitle: { marginBottom: 10, fontSize: 20, lineHeight: 27, fontWeight: "900", color: COLORS.text },
  actionCard: { minHeight: 82, marginBottom: 10, padding: 13, borderRadius: 18, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.outlineVariant, flexDirection: "row", alignItems: "center" },
  actionIconGreen: { width: 46, height: 46, borderRadius: 15, backgroundColor: COLORS.primarySoft, alignItems: "center", justifyContent: "center" },
  actionIconPeach: { width: 46, height: 46, borderRadius: 15, backgroundColor: COLORS.secondarySoft, alignItems: "center", justifyContent: "center" },
  actionTextWrap: { flex: 1, marginHorizontal: 11 },
  actionTitle: { fontSize: 16, lineHeight: 22, fontWeight: "800", color: COLORS.text },
  actionDescription: { marginTop: 2, fontSize: 13, lineHeight: 18, color: COLORS.textSecondary },
  exerciseButton: { minHeight: 56, marginTop: 3, borderRadius: 17, backgroundColor: COLORS.primary, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7 },
  exerciseButtonText: { fontSize: 16, fontWeight: "800", color: COLORS.surface },
  pressed: { opacity: 0.75, transform: [{ scale: 0.985 }] },
});
