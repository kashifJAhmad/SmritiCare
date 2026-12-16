import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { API_BASE_URL } from "../../constants/api";
import { useForegroundRefresh } from "../../hooks/useForegroundRefresh";
import { getToken } from "../../services/authStorage";
import { apiFetch } from "../../services/offlineApi";
import { readApiJson } from "../../services/apiResponse";
import { loadCaregiverCognitiveSections, type CognitiveRecord, type GameRecord, type CaregiverAssessmentRecord, type CaregiverAuditRecord } from "../../services/caregiverCognitiveApi";

const COLORS = {
  background: "#F4FAFF",

  primary: "#00450D",
  primaryContainer: "#1B5E20",
  onPrimary: "#FFFFFF",
  onPrimaryContainer: "#90D689",

  secondary: "#00629E",
  secondaryContainer: "#D7EEFF",
  secondaryFixed: "#D9E6DA",
  onSecondaryFixed: "#131E17",

  surface: "#FFFFFF",
  surfaceContainer: "#EAF3F7",
  surfaceContainerLow: "#E9F6FD",
  surfaceContainerHigh: "#E2EEF4",

  greenSoft: "#E2F3E0",
  greenBorder: "#B7DDB3",

  onSurface: "#111D23",
  onSurfaceVariant: "#41493E",
  outline: "#717A6D",
  outlineVariant: "#C0C9BB",

  error: "#BA1A1A",
};

type MaterialIconName = string;

type CognitiveProgressScreenProps = {
  onBack?: () => void;
  onHome?: () => void;
  onSchedule?: () => void;
  onMemory?: () => void;
  onProfile?: () => void;
};

type Category = {
  title: string;
  score: number;
  icon: MaterialIconName;
  description: string;
};

type ConnectedPatient = {
  id: string;
  patientId: string;
  patient?: { id: string; fullName: string; age?: number | null };
};

type ApiBody<T> = { success?: boolean; message?: string } & T;

const filterOptions = ["7 Days", "30 Days", "All-Time"];

export default function CognitiveProgressScreen({
  onBack,
  onHome,
  onSchedule,
  onMemory,
  onProfile,
}: CognitiveProgressScreenProps) {
  const insets = useSafeAreaInsets();

  const [selectedFilter, setSelectedFilter] =
    useState("7 Days");

  const [patients, setPatients] = useState<ConnectedPatient[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState("");
  const [scores, setScores] = useState<CognitiveRecord[]>([]);
  const [gameResults, setGameResults] = useState<GameRecord[]>([]);
  const [loadingProgress, setLoadingProgress] = useState(true);
  const [progressError, setProgressError] = useState<string | null>(null);
  const [scoresError, setScoresError] = useState<string | null>(null);
  const [gameResultsError, setGameResultsError] = useState<string | null>(null);
  const [assessmentsError, setAssessmentsError] = useState<string | null>(null);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [assessments, setAssessments] = useState<CaregiverAssessmentRecord[]>([]);
  const [assessmentAudit, setAssessmentAudit] = useState<CaregiverAuditRecord[]>([]);
  const [assessmentModalVisible, setAssessmentModalVisible] = useState(false);
  const [editingAssessmentId, setEditingAssessmentId] = useState<string | null>(null);
  const [assessmentCategory, setAssessmentCategory] = useState("Daily activity");
  const [assessmentScore, setAssessmentScore] = useState("");
  const [assessmentNotes, setAssessmentNotes] = useState("");
  const [assessmentReason, setAssessmentReason] = useState("");
  const [savingAssessment, setSavingAssessment] = useState(false);

  const loadProgress = useCallback(async () => {
    const token = await getToken();
    if (!token) {
      setProgressError("Please sign in again to view patient progress.");
      setLoadingProgress(false);
      return;
    }

    try {
      const patientResponse = await apiFetch(`${API_BASE_URL}/api/caregiver-connections/patients`, {
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      });
      const patientBody = await readApiJson<ApiBody<{ patients?: ConnectedPatient[] }>>(patientResponse, "Unable to load connected patients.");
      if (!patientBody.success) throw new Error(patientBody.message || "Unable to load connected patients.");
      const connected = Array.isArray(patientBody.patients) ? patientBody.patients as ConnectedPatient[] : [];
      setPatients(connected);
      const selected = connected.find((item) => item.patientId === selectedPatientId || item.patient?.id === selectedPatientId) || connected[0];
      if (!selected) {
        setSelectedPatientId("");
        setScores([]);
        setGameResults([]);
        setAssessments([]);
        setAssessmentAudit([]);
        setScoresError(null);
        setGameResultsError(null);
        setAssessmentsError(null);
        setAuditError(null);
        setProgressError(null);
        return;
      }
      const patientId = selected.patientId || selected.patient?.id;
      if (!patientId) throw new Error("The connected patient record is incomplete.");
      if (patientId !== selectedPatientId) setSelectedPatientId(patientId);

      const { scores: scoresResult, gameResults: gamesResult, assessments: assessmentsResult, audit: auditResult } = await loadCaregiverCognitiveSections({
        scores: apiFetch(`${API_BASE_URL}/api/games/patient/${encodeURIComponent(patientId)}/cognitive-scores`, {
          headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
        }),
        gameResults: apiFetch(`${API_BASE_URL}/api/games/patient/${encodeURIComponent(patientId)}/results`, {
          headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
        }),
        assessments: apiFetch(`${API_BASE_URL}/api/caregiver-ecosystem/patients/${encodeURIComponent(patientId)}/assessments`, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } }),
        audit: apiFetch(`${API_BASE_URL}/api/caregiver-ecosystem/patients/${encodeURIComponent(patientId)}/assessment-audit`, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } }),
      });
      setScores(scoresResult.body && Array.isArray(scoresResult.body.scores) ? scoresResult.body.scores : []);
      setScoresError(scoresResult.error);
      setGameResults(gamesResult.body && Array.isArray(gamesResult.body.results) ? gamesResult.body.results : []);
      setGameResultsError(gamesResult.error);
      setAssessments(assessmentsResult.body && Array.isArray(assessmentsResult.body.assessments) ? assessmentsResult.body.assessments : []);
      setAssessmentsError(assessmentsResult.error);
      setAssessmentAudit(auditResult.body && Array.isArray(auditResult.body.audit) ? auditResult.body.audit : []);
      setAuditError(auditResult.error);
      setProgressError(null);
    } catch (error) {
      setProgressError(error instanceof Error ? error.message : "Unable to load patient progress.");
    } finally {
      setLoadingProgress(false);
    }
  }, [selectedPatientId]);

  useEffect(() => {
    loadProgress().catch(() => undefined);
  }, [loadProgress]);
  useForegroundRefresh(loadProgress, 60_000);

  const selectedPatient = patients.find((item) => item.patientId === selectedPatientId || item.patient?.id === selectedPatientId);
  const latestScore = scores[0];
  const visibleGameResults = useMemo(() => {
    const now = Date.now();
    const cutoff = selectedFilter === "7 Days" ? 7 : selectedFilter === "30 Days" ? 30 : null;
    return gameResults.filter((result) => !cutoff || now - Date.parse(result.playedAt) <= cutoff * 24 * 60 * 60 * 1000);
  }, [gameResults, selectedFilter]);
  const scoreCategories: Category[] = latestScore ? [
    ...(typeof latestScore.memory === "number" ? [{ title: "Memory", score: latestScore.memory, icon: "psychology", description: "Latest recorded memory practice dimension." }] : []),
    ...(typeof latestScore.attention === "number" ? [{ title: "Attention", score: latestScore.attention, icon: "center-focus-strong", description: "Latest recorded attention practice dimension." }] : []),
    ...(typeof latestScore.reaction === "number" ? [{ title: "Reaction", score: latestScore.reaction, icon: "flash-on", description: "Latest recorded reaction practice dimension." }] : []),
  ] : [];
  const displayScore = latestScore ? Math.max(0, Math.min(100, Math.round(latestScore.score))) : null;

  const beginAssessment = (record?: CaregiverAssessmentRecord) => {
    setEditingAssessmentId(record?.id || null);
    setAssessmentCategory(record?.category || "Daily activity");
    setAssessmentScore(record?.score == null ? "" : String(record.score));
    setAssessmentNotes(record?.notes || "");
    setAssessmentReason("");
    setAssessmentModalVisible(true);
  };

  const saveAssessment = async () => {
    if (!selectedPatientId || !assessmentCategory.trim() || !assessmentReason.trim() || savingAssessment) return;
    const score = assessmentScore.trim() ? Number(assessmentScore) : null;
    if (score !== null && (!Number.isInteger(score) || score < 0 || score > 100)) { Alert.alert("Check score", "Enter a whole number from 0 to 100, or leave the score blank."); return; }
    setSavingAssessment(true);
    try {
      const token = await getToken();
      if (!token) throw new Error("Please sign in again.");
      const editing = Boolean(editingAssessmentId);
      const url = `${API_BASE_URL}/api/caregiver-ecosystem/patients/${encodeURIComponent(selectedPatientId)}/assessments${editing ? `/${encodeURIComponent(editingAssessmentId!)}` : ""}`;
      const response = await apiFetch(url, { method: editing ? "PUT" : "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ score, category: assessmentCategory.trim(), notes: assessmentNotes.trim(), reason: assessmentReason.trim() }) });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "Unable to save this assessment.");
      setAssessmentModalVisible(false);
      await loadProgress();
      Alert.alert("Saved", editing ? "The correction and its audit record were saved." : "Caregiver assessment saved separately from the patient's game scores.");
    } catch (error) { Alert.alert("Assessment", error instanceof Error ? error.message : "Unable to save this assessment."); }
    finally { setSavingAssessment(false); }
  };

  return (
    <View style={styles.screen}>
      {/* ================================================================ */}
      {/* Header                                                           */}
      {/* ================================================================ */}

      <View
        style={[
          styles.header,
          { paddingTop: insets.top },
        ]}
      >
        <View style={styles.headerInner}>
          <Pressable
            onPress={onBack}
            style={({ pressed }) => [
              styles.headerButton,
              pressed && styles.pressed,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <MaterialIcons
              name="arrow-back"
              size={25}
              color={COLORS.onSurface}
            />
          </Pressable>

          <View style={styles.headerBrand}>
            <Text style={styles.headerTitle}>
              SmritiCare
            </Text>

            <Text style={styles.headerSubtitle}>
              Caregiver
            </Text>
          </View>

          <View style={styles.profileCircle}>
            <MaterialIcons
              name="person"
              size={19}
              color={COLORS.onPrimary}
            />
          </View>
        </View>
      </View>

      {/* ================================================================ */}
      {/* Main Content                                                     */}
      {/* ================================================================ */}

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: insets.top + 80,
            paddingBottom: insets.bottom + 115,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Patient Context */}

        <View style={styles.patientStrip}>
          <View style={styles.patientInfo}>
            <View style={styles.patientIconCircle}>
              <MaterialIcons
                name="elderly"
                size={24}
                color={COLORS.primary}
              />
            </View>

            <View style={styles.patientTextContainer}>
              <Text
                style={styles.patientName}
                numberOfLines={1}
              >
                {selectedPatient?.patient?.fullName || (loadingProgress ? "Loading patient…" : "No patient selected")}
              </Text>

              <View style={styles.performanceRow}>
                <View style={styles.performanceDot} />

                <Text style={styles.performanceText}>
                  {selectedPatient?.patient?.age ? `${selectedPatient.patient.age} years • ` : ""}{scores.length} recorded practice scores
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.patientStatusIcon}>
            <MaterialIcons
              name="monitor-heart"
              size={23}
              color={COLORS.secondary}
            />
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {patients.map((item) => {
            const id = item.patientId || item.patient?.id;
            if (!id) return null;
            const selected = id === selectedPatientId;
            return <Pressable key={item.id} onPress={() => setSelectedPatientId(id)} style={({ pressed }) => [styles.filterPill, selected ? styles.filterPillSelected : styles.filterPillUnselected, pressed && styles.pressed]}><Text style={[styles.filterText, selected ? styles.filterTextSelected : styles.filterTextUnselected]}>{item.patient?.fullName || "Connected patient"}</Text></Pressable>;
          })}
        </ScrollView>

        {/* Page Title */}

        <View style={styles.titleSection}>
          <View style={styles.headingLabelRow}>
            <View style={styles.headingDot} />

            <Text style={styles.headingLabel}>
              PATIENT INSIGHTS
            </Text>
          </View>

          <Text style={styles.mainTitle}>
            Cognitive Progress & Insights
          </Text>

          <Text style={styles.subtitle}>
            Gentle daily tracking across culturally rooted
            engagement games.
          </Text>
        </View>

        {/* ============================================================ */}
        {/* Filters                                                       */}
        {/* ============================================================ */}

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {filterOptions.map((filter) => {
            const isSelected =
              selectedFilter === filter;

            return (
              <Pressable
                key={filter}
                onPress={() =>
                  setSelectedFilter(filter)
                }
                style={({ pressed }) => [
                  styles.filterPill,
                  isSelected
                    ? styles.filterPillSelected
                    : styles.filterPillUnselected,
                  pressed && styles.pressed,
                ]}
              >
                {isSelected && (
                  <MaterialIcons
                    name="check"
                    size={17}
                    color={COLORS.onPrimary}
                  />
                )}

                <Text
                  style={[
                    styles.filterText,
                    isSelected
                      ? styles.filterTextSelected
                      : styles.filterTextUnselected,
                  ]}
                >
                  {filter}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* ============================================================ */}
        {/* Overall Score                                                */}
        {/* ============================================================ */}

        <View style={styles.scoreCard}>
          <View style={styles.scoreHeader}>
            <View style={styles.scoreHeading}>
              <Text style={styles.scoreLabel}>
                PRACTICE RECORD
              </Text>

              <Text style={styles.scoreCardTitle}>
                Cognitive Score
              </Text>
            </View>

            <View style={styles.trendBadge}>
              <Text style={styles.trendText}>
                {scores.length} records
              </Text>
            </View>
          </View>

          <View style={styles.scoreMainRow}>
            {/* Score Circle */}

            <View style={styles.progressCircle}>
              <View style={styles.progressTrack} />

              <View
                style={[
                  styles.progressValue,
                  {
                    transform: [
                      {
                        rotate: `${((displayScore ?? 0) / 100) * 360}deg`,
                      },
                    ],
                  },
                ]}
              />

              <View style={styles.progressInner}>
                <Text style={styles.scoreNumber}>
                  {displayScore ?? "—"}
                </Text>

                <Text style={styles.scoreOutOf}>
                  / 100
                </Text>
              </View>
            </View>

            {/* Description */}

            <View style={styles.scoreDescription}>
              <View style={styles.doingGreatRow}>
                  <MaterialIcons
                  name="history"
                  size={20}
                  color={COLORS.primary}
                />

                <Text style={styles.doingGreat}>
                  {latestScore ? "Latest practice" : scoresError ? "Score unavailable" : "No score yet"}
                </Text>
              </View>

              <Text style={styles.descriptionText}>
                {latestScore ? "This is a game-practice score, not a medical assessment." : scoresError || "A score will appear after the patient completes a supported game."}
              </Text>

              <Text style={styles.weekComparison}>
                {latestScore ? new Date(latestScore.recordedAt).toLocaleDateString() : "No completed sessions recorded"}
              </Text>
            </View>
          </View>

          {/* Context Banner */}

          <View style={styles.contextBanner}>
            <View style={styles.contextIcon}>
              <MaterialIcons
                name="landscape"
                size={32}
                color={COLORS.onPrimaryContainer}
              />
            </View>

            <View style={styles.contextContent}>
              <Text style={styles.contextLabel}>
                CARE INSIGHT
              </Text>

              <Text style={styles.contextText}>
                Practice results describe game activity only. They do not diagnose dementia or measure clinical cognitive ability.
              </Text>
            </View>
          </View>
        </View>

        {/* ============================================================ */}
        {/* Category Breakdown                                            */}
        {/* ============================================================ */}

        <View style={styles.categorySection}>
          <View style={styles.sectionHeader}>
            <View>
              <Text style={styles.sectionLabel}>
                PERFORMANCE
              </Text>

              <Text style={styles.sectionTitle}>
                Category Breakdown
              </Text>
            </View>

            <View style={styles.focusBadge}>
              <Text style={styles.focusAreas}>
              {scoreCategories.length} areas
              </Text>
            </View>
          </View>

          {scoreCategories.map((category) => (
            <CategoryCard
              key={category.title}
              category={category}
            />
          ))}
          {!scoreCategories.length ? <Text style={styles.categoryDescription}>{scoresError || "No separate memory, attention, or reaction values have been recorded for this patient yet."}</Text> : null}
        </View>

        <View style={styles.aiCard}>
          <Text style={styles.sectionLabel}>COMPLETED ACTIVITIES</Text>
          <Text style={styles.sectionTitle}>Recent game practice</Text>
          {loadingProgress ? <ActivityIndicator color={COLORS.primary} /> : progressError ? <Text style={styles.categoryDescription}>{progressError}</Text> : gameResultsError ? <Text style={styles.categoryDescription}>{gameResultsError}</Text> : !selectedPatient ? <Text style={styles.categoryDescription}>No connected patients are available.</Text> : visibleGameResults.length ? visibleGameResults.slice(0, 12).map((result) => (
            <View key={result.id} style={styles.categoryCard}>
              <Text style={styles.categoryTitle}>{(result.game?.name || "Cognitive game").replace(/-/g, " ")}</Text>
              <Text style={styles.categoryDescription}>{result.score} points{result.duration ? ` · ${Math.round(result.duration / 60)} min` : ""} · {new Date(result.playedAt).toLocaleDateString()}</Text>
            </View>
          )) : <Text style={styles.categoryDescription}>No completed games in this time period.</Text>}
          <Text style={styles.nonDiagnosticText}>Game scores describe practice performance only. They are not diagnoses, a dementia stage, or a clinically validated assessment.</Text>
        </View>
        <View style={styles.aiCard}>
          <Text style={styles.sectionLabel}>SEPARATE CAREGIVER RECORDS</Text>
          <Text style={styles.sectionTitle}>Caregiver assessments</Text>
          <Text style={styles.categoryDescription}>These do not change the patient's original game results and are not a clinical diagnosis.</Text>
          {assessmentsError ? <Text style={styles.categoryDescription}>{assessmentsError}</Text> : null}
          <Pressable onPress={() => beginAssessment()} style={({ pressed }) => [styles.primaryButton, pressed && styles.buttonPressed]}><MaterialIcons name="add" size={22} color={COLORS.onPrimary} /><Text style={styles.primaryButtonText}>Add assessment</Text></Pressable>
          {assessments.map((record) => <View key={record.id} style={styles.categoryCard}><Text style={styles.categoryTitle}>{record.category}{record.score === null ? "" : ` · ${record.score}/100`}</Text>{record.notes ? <Text style={styles.categoryDescription}>{record.notes}</Text> : null}<Text style={styles.categoryDescription}>{record.reason} · {new Date(record.recordedAt).toLocaleDateString()}</Text><Pressable onPress={() => beginAssessment(record)} accessibilityRole="button"><Text style={{ color: COLORS.primary, fontWeight: "700", paddingTop: 8 }}>Correct (adds audit record)</Text></Pressable></View>)}
          <Text style={[styles.sectionLabel, { marginTop: 16 }]}>AUDIT HISTORY</Text>
          {auditError ? <Text style={styles.categoryDescription}>{auditError}</Text> : null}
          {assessmentAudit.length ? assessmentAudit.map((item) => <Text key={item.id} style={styles.categoryDescription}>{item.recordType.replace(/_/g, " ")} · {item.reason} · {new Date(item.createdAt).toLocaleString()}</Text>) : <Text style={styles.categoryDescription}>No assessment changes recorded.</Text>}
        </View>
        {/* ============================================================ */}
        <View style={styles.ctaSection}>
          <Pressable onPress={() => { setLoadingProgress(true); loadProgress().catch(() => undefined); }} style={({ pressed }) => [styles.primaryButton, pressed && styles.buttonPressed]}>
            <MaterialIcons name="refresh" size={23} color={COLORS.onPrimary} />
            <Text style={styles.primaryButtonText}>Refresh progress</Text>
          </Pressable>
        </View>
      </ScrollView>

      <Modal visible={assessmentModalVisible} transparent animationType="slide" onRequestClose={() => setAssessmentModalVisible(false)}>
        <View style={{ flex: 1, justifyContent: "center", padding: 20, backgroundColor: "#0008" }}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, borderRadius: 20, backgroundColor: "#FFFFFF" }}>
            <Text style={{ color: COLORS.onSurface, fontSize: 22, fontWeight: "700", marginBottom: 8 }}>{editingAssessmentId ? "Correct assessment" : "New caregiver assessment"}</Text>
            <Text style={{ color: COLORS.onSurfaceVariant, marginBottom: 14 }}>This record is separate from game scores. A reason is saved to the audit history.</Text>
            <TextInput value={assessmentCategory} onChangeText={setAssessmentCategory} placeholder="Category" maxLength={80} style={{ borderWidth: 1, borderColor: COLORS.outlineVariant, borderRadius: 12, padding: 12, marginBottom: 10, color: COLORS.onSurface }} />
            <TextInput value={assessmentScore} onChangeText={setAssessmentScore} placeholder="Optional score 0–100" keyboardType="number-pad" style={{ borderWidth: 1, borderColor: COLORS.outlineVariant, borderRadius: 12, padding: 12, marginBottom: 10, color: COLORS.onSurface }} />
            <TextInput value={assessmentNotes} onChangeText={setAssessmentNotes} placeholder="Optional notes" multiline maxLength={3000} style={{ minHeight: 72, borderWidth: 1, borderColor: COLORS.outlineVariant, borderRadius: 12, padding: 12, marginBottom: 10, color: COLORS.onSurface }} />
            <TextInput value={assessmentReason} onChangeText={setAssessmentReason} placeholder="Required reason for recording or correction" multiline maxLength={2000} style={{ minHeight: 72, borderWidth: 1, borderColor: COLORS.outlineVariant, borderRadius: 12, padding: 12, marginBottom: 10, color: COLORS.onSurface }} />
            <View style={{ flexDirection: "row", gap: 10 }}><Pressable onPress={() => setAssessmentModalVisible(false)} style={{ flex: 1, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: COLORS.outlineVariant, alignItems: "center" }}><Text style={{ color: COLORS.primary, fontWeight: "700" }}>Cancel</Text></Pressable><Pressable onPress={() => void saveAssessment()} disabled={savingAssessment || !assessmentReason.trim()} style={{ flex: 1, padding: 14, borderRadius: 12, backgroundColor: COLORS.primary, alignItems: "center", opacity: savingAssessment || !assessmentReason.trim() ? 0.6 : 1 }}><Text style={{ color: "#FFFFFF", fontWeight: "700" }}>{savingAssessment ? "Saving…" : "Save"}</Text></Pressable></View>
          </ScrollView>
        </View>
      </Modal>

      {/* ================================================================ */}
      {/* Bottom Navigation                                                 */}
      {/* ================================================================ */}

      <View
        style={[
          styles.bottomNav,
          {
            paddingBottom: Math.max(
              insets.bottom,
              8
            ),
          },
        ]}
      >
        <BottomNavItem
          icon="home"
          label="Home"
          onPress={onHome}
        />

        <BottomNavItem
          icon="notifications-active"
          label="Remind"
          onPress={onSchedule}
        />

        <BottomNavItem
          icon="psychology"
          label="Memory"
          active
          onPress={onMemory}
        />

        <BottomNavItem
          icon="person"
          label="Profile"
          onPress={onProfile}
        />
      </View>
    </View>
  );
}

/* ========================================================================== */
/* Category Card                                                              */
/* ========================================================================== */

function CategoryCard({
  category,
}: {
  category: Category;
}) {
  return (
    <View style={styles.categoryCard}>
      <View style={styles.categoryTopRow}>
        <View style={styles.categoryTitleRow}>
          <View style={styles.categoryIcon}>
            <MaterialIcons
              name={category.icon}
              size={20}
              color={COLORS.primary}
            />
          </View>

          <Text
            style={styles.categoryTitle}
            numberOfLines={2}
          >
            {category.title}
          </Text>
        </View>

        <Text style={styles.categoryScore}>
          {Math.max(0, Math.min(100, category.score))}%
        </Text>
      </View>

      <View style={styles.progressBarTrack}>
        <View
          style={[
            styles.progressBarFill,
            {
              width: `${Math.max(0, Math.min(100, category.score))}%`,
            },
          ]}
        />
      </View>

      <Text style={styles.categoryDescription}>
        {category.description}
      </Text>
    </View>
  );
}

/* ========================================================================== */
/* Bottom Navigation                                                          */
/* ========================================================================== */

type BottomNavItemProps = {
  icon: MaterialIconName;
  label: string;
  active?: boolean;
  onPress?: () => void;
};

function BottomNavItem({
  icon,
  label,
  active = false,
  onPress,
}: BottomNavItemProps) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.navItem,
        pressed && styles.pressed,
      ]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <View
        style={[
          styles.navIconContainer,
          active &&
            styles.navIconContainerActive,
        ]}
      >
        <MaterialIcons
          name={icon}
          size={23}
          color={
            active
              ? COLORS.primary
              : COLORS.onSurfaceVariant
          }
        />
      </View>

      <Text
        style={[
          styles.navLabel,
          active
            ? styles.navLabelActive
            : styles.navLabelInactive,
        ]}
      >
        {label}
      </Text>

      {active && (
        <View style={styles.navIndicator} />
      )}
    </Pressable>
  );
}

/* ========================================================================== */
/* Styles                                                                     */
/* ========================================================================== */

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  /* Header */

  header: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 50,
    backgroundColor: COLORS.background,
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 3,
  },

  headerInner: {
    height: 64,
    maxWidth: 560,
    width: "100%",
    alignSelf: "center",
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  headerButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },

  headerBrand: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },

  headerTitle: {
    color: COLORS.primary,
    fontSize: 23,
    lineHeight: 29,
    fontWeight: "700",
  },

  headerSubtitle: {
    color: COLORS.onSurfaceVariant,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "600",
  },

  profileCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },

  /* Main */

  scrollView: {
    flex: 1,
  },

  content: {
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    paddingHorizontal: 20,
    gap: 20,
  },

  /* Patient Strip */

  patientStrip: {
    minHeight: 68,
    borderRadius: 16,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    paddingHorizontal: 15,
    paddingVertical: 11,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  patientInfo: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
  },

  patientIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.greenSoft,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 11,
  },

  patientTextContainer: {
    flex: 1,
    minWidth: 0,
  },

  patientName: {
    color: COLORS.onSurface,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: "700",
  },

  performanceRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 2,
  },

  performanceDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.primary,
    marginRight: 5,
  },

  performanceText: {
    color: COLORS.onSurfaceVariant,
    fontSize: 13,
    lineHeight: 18,
  },

  patientStatusIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.secondaryContainer,
    alignItems: "center",
    justifyContent: "center",
  },

  /* Title */

  titleSection: {
    gap: 4,
  },

  headingLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginBottom: 2,
  },

  headingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.primary,
  },

  headingLabel: {
    color: COLORS.primary,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "800",
    letterSpacing: 0.8,
  },

  mainTitle: {
    color: COLORS.onSurface,
    fontSize: 29,
    lineHeight: 37,
    fontWeight: "700",
  },

  subtitle: {
    color: COLORS.onSurfaceVariant,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 2,
  },

  /* Filters */

  filterRow: {
    gap: 8,
    paddingVertical: 2,
  },

  filterPill: {
    minHeight: 46,
    paddingHorizontal: 18,
    borderRadius: 23,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },

  filterPillSelected: {
    backgroundColor: COLORS.primary,
  },

  filterPillUnselected: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
  },

  filterText: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "700",
  },

  filterTextSelected: {
    color: COLORS.onPrimary,
  },

  filterTextUnselected: {
    color: COLORS.onSurfaceVariant,
  },

  /* Score Card */

  scoreCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 18,
    gap: 17,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
  },

  scoreHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },

  scoreHeading: {
    flex: 1,
  },

  scoreLabel: {
    color: COLORS.secondary,
    fontSize: 10,
    lineHeight: 14,
    fontWeight: "800",
    letterSpacing: 0.9,
  },

  scoreCardTitle: {
    color: COLORS.onSurface,
    fontSize: 20,
    lineHeight: 26,
    fontWeight: "700",
    marginTop: 1,
  },

  trendBadge: {
    backgroundColor: COLORS.greenSoft,
    borderWidth: 1,
    borderColor: COLORS.greenBorder,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 15,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },

  trendText: {
    color: COLORS.primary,
    fontSize: 13,
    lineHeight: 17,
    fontWeight: "700",
  },

  scoreMainRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 19,
  },

  /* Circle */

  progressCircle: {
    width: 108,
    height: 108,
    borderRadius: 54,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },

  progressTrack: {
    position: "absolute",
    width: 108,
    height: 108,
    borderRadius: 54,
    borderWidth: 10,
    borderColor: COLORS.surfaceContainer,
  },

  progressValue: {
    position: "absolute",
    width: 108,
    height: 108,
    borderRadius: 54,
    borderWidth: 10,
    borderColor: COLORS.primary,
    borderRightColor: "transparent",
    borderBottomColor: "transparent",
  },

  progressInner: {
    alignItems: "center",
    justifyContent: "center",
  },

  scoreNumber: {
    color: COLORS.primary,
    fontSize: 29,
    lineHeight: 32,
    fontWeight: "700",
  },

  scoreOutOf: {
    color: COLORS.onSurfaceVariant,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "600",
  },

  scoreDescription: {
    flex: 1,
    gap: 5,
  },

  doingGreatRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },

  doingGreat: {
    color: COLORS.onSurface,
    fontSize: 19,
    lineHeight: 25,
    fontWeight: "700",
  },

  descriptionText: {
    color: COLORS.onSurfaceVariant,
    fontSize: 14,
    lineHeight: 21,
  },

  weekComparison: {
    color: COLORS.primary,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: "700",
  },

  /* Context */

  contextBanner: {
    minHeight: 86,
    borderRadius: 13,
    overflow: "hidden",
    backgroundColor: COLORS.primaryContainer,
    flexDirection: "row",
    alignItems: "center",
  },

  contextIcon: {
    width: 78,
    alignItems: "center",
    justifyContent: "center",
  },

  contextContent: {
    flex: 1,
    paddingVertical: 12,
    paddingRight: 14,
  },

  contextLabel: {
    color: COLORS.onPrimaryContainer,
    fontSize: 10,
    lineHeight: 14,
    fontWeight: "800",
    letterSpacing: 0.8,
  },

  contextText: {
    color: COLORS.onPrimary,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "600",
    marginTop: 2,
  },

  /* Categories */

  categorySection: {
    gap: 12,
  },

  sectionHeader: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
  },

  sectionLabel: {
    color: COLORS.secondary,
    fontSize: 10,
    lineHeight: 14,
    fontWeight: "800",
    letterSpacing: 0.9,
  },

  sectionTitle: {
    color: COLORS.onSurface,
    fontSize: 23,
    lineHeight: 30,
    fontWeight: "700",
  },

  focusBadge: {
    backgroundColor: COLORS.surfaceContainerHigh,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },

  focusAreas: {
    color: COLORS.onSurfaceVariant,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "700",
  },

  categoryCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 15,
    padding: 15,
    gap: 10,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
  },

  categoryTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },

  categoryTitleRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  categoryIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.secondaryContainer,
    alignItems: "center",
    justifyContent: "center",
  },

  categoryTitle: {
    flex: 1,
    color: COLORS.onSurface,
    fontSize: 17,
    lineHeight: 23,
    fontWeight: "600",
  },

  categoryScore: {
    color: COLORS.primary,
    fontSize: 20,
    lineHeight: 26,
    fontWeight: "700",
  },

  progressBarTrack: {
    width: "100%",
    height: 9,
    borderRadius: 5,
    backgroundColor: COLORS.surfaceContainer,
    overflow: "hidden",
  },

  progressBarFill: {
    height: "100%",
    borderRadius: 5,
    backgroundColor: COLORS.primary,
  },

  categoryDescription: {
    color: COLORS.onSurfaceVariant,
    fontSize: 14,
    lineHeight: 20,
  },

  /* AI */

  aiCard: {
    backgroundColor: COLORS.secondaryFixed,
    borderRadius: 17,
    padding: 18,
    gap: 15,
  },

  aiHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },

  aiTitleRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },

  aiIcon: {
    width: 43,
    height: 43,
    borderRadius: 22,
    backgroundColor: COLORS.surface,
    alignItems: "center",
    justifyContent: "center",
  },

  aiTitleContainer: {
    flex: 1,
  },

  aiLabel: {
    color: COLORS.secondary,
    fontSize: 9,
    lineHeight: 13,
    fontWeight: "800",
    letterSpacing: 0.7,
  },

  aiTitle: {
    color: COLORS.onSurface,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: "700",
    marginTop: 1,
  },

  activeBadge: {
    backgroundColor: "#ACF4A4",
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 15,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },

  activeBadgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.primary,
  },

  activeBadgeText: {
    color: COLORS.primary,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
  },

  levelRow: {
    flexDirection: "row",
    gap: 10,
  },

  levelCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 11,
    padding: 13,
    gap: 3,
  },

  levelLabel: {
    color: COLORS.onSurfaceVariant,
    fontSize: 10,
    lineHeight: 14,
    fontWeight: "700",
    letterSpacing: 0.5,
  },

  levelNumber: {
    color: COLORS.primary,
    fontSize: 21,
    lineHeight: 27,
    fontWeight: "700",
  },

  recommendedLevel: {
    color: COLORS.primaryContainer,
  },

  levelDescription: {
    color: COLORS.onSurfaceVariant,
    fontSize: 12,
    lineHeight: 17,
  },

  insightsBox: {
    backgroundColor: "rgba(255,255,255,0.78)",
    borderRadius: 11,
    padding: 13,
    gap: 12,
  },

  insightRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 9,
  },

  insightIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.greenSoft,
    alignItems: "center",
    justifyContent: "center",
  },

  insightText: {
    flex: 1,
    color: COLORS.onSurface,
    fontSize: 13,
    lineHeight: 20,
  },

  secondaryInsightText: {
    flex: 1,
    color: COLORS.onSurfaceVariant,
    fontSize: 13,
    lineHeight: 20,
  },

  boldText: {
    color: COLORS.onSurface,
    fontWeight: "700",
  },

  nonDiagnosticText: {
    color: COLORS.onSurfaceVariant,
    fontSize: 11,
    lineHeight: 15,
    fontStyle: "italic",
  },

  /* CTA */

  ctaSection: {
    gap: 10,
    paddingTop: 2,
  },

  primaryButton: {
    minHeight: 55,
    borderRadius: 13,
    backgroundColor: COLORS.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 5,
    elevation: 2,
  },

  primaryButtonText: {
    color: COLORS.onPrimary,
    fontSize: 17,
    lineHeight: 23,
    fontWeight: "700",
  },

  secondaryButton: {
    minHeight: 55,
    borderRadius: 13,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },

  secondaryButtonText: {
    color: COLORS.onSurface,
    fontSize: 17,
    lineHeight: 23,
    fontWeight: "700",
  },

  buttonPressed: {
    opacity: 0.75,
    transform: [{ scale: 0.99 }],
  },

  /* Bottom Navigation */

  bottomNav: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    minHeight: 80,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.outlineVariant,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    paddingHorizontal: 4,
    zIndex: 50,
  },

  navItem: {
    minWidth: 56,
    minHeight: 58,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 5,
  },

  navIconContainer: {
    width: 42,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },

  navIconContainerActive: {
    backgroundColor: COLORS.greenSoft,
  },

  navLabel: {
    fontSize: 12,
    lineHeight: 16,
    marginTop: 2,
  },

  navLabelActive: {
    color: COLORS.primary,
    fontWeight: "700",
  },

  navLabelInactive: {
    color: COLORS.onSurfaceVariant,
    fontWeight: "500",
  },

  navIndicator: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: COLORS.primary,
    marginTop: 2,
  },

  pressed: {
    opacity: 0.7,
  },
});
