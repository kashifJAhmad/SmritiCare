import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";
import { API_BASE_URL } from "../../constants/api";
import { apiFetch } from "../../services/offlineApi";
import { readApiJson } from "../../services/apiResponse";
import { getToken, medicalApi } from "../../services/auth";
import type { MedicalPermissionUpdate } from "../../../web/src/api/types";
import { getToken as getStoredToken } from "../../services/authStorage";
import MedicalHelpScreen from "./MedicalHelpScreen";
import DoctorAppointmentsScreen from "./DoctorAppointmentsScreen";
import { caregiverMedicalActions, normalizeConnectedPatients, type ConnectedPatient } from "./caregiverMedicalAccess";

type ConnectionRow = { patientId?: string; id?: string; patient?: { id?: string; fullName?: string; email?: string }; name?: string; fullName?: string };
type PatientsResponse = { success: boolean; patients?: ConnectionRow[] };
type Props = { onBack?: () => void };
type ViewState = "select" | "menu" | "documents" | "appointments";
const permissionRows: Array<[keyof MedicalPermissionUpdate, string]> = [
  ["canViewDocuments", "View documents"],
  ["canUploadDocuments", "Upload documents"],
  ["canDownloadDocuments", "Download documents"],
  ["canManageAppointments", "Manage appointments"],
  ["canDeleteDocuments", "Archive documents"],
];
const c = { bg: "#FBF9F1", card: "#FFFFFF", green: "#3F6F45", pale: "#E7EFE3", text: "#1B1C17", muted: "#62665E", border: "#D9DDD4", error: "#9B3F32" };

export default function CaregiverMedicalHelpScreen({ onBack }: Props) {
  const [patients, setPatients] = useState<ConnectedPatient[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState("");
  const [view, setView] = useState<ViewState>("select");
  const [permissions, setPermissions] = useState<MedicalPermissionUpdate | null>(null);
  const [loadingPatients, setLoadingPatients] = useState(true);
  const [loadingPermissions, setLoadingPermissions] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [permissionRefreshKey, setPermissionRefreshKey] = useState(0);
  const [error, setError] = useState("");
  const selectedPatient = useMemo(() => patients.find(patient => patient.id === selectedPatientId) || null, [patients, selectedPatientId]);

  const loadPatients = useCallback(async (refresh = false) => {
    setError("");
    if (refresh) setRefreshing(true); else setLoadingPatients(true);
    try {
      const token = await getStoredToken();
      if (!token) throw new Error("Please sign in again.");
      const response = await apiFetch(`${API_BASE_URL}/api/caregiver-connections/patients`, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } });
      const result = await readApiJson<PatientsResponse>(response, "Unable to load connected patients.");
      if (!result.success) throw new Error("Unable to load connected patients.");
      const next = normalizeConnectedPatients(Array.isArray(result.patients) ? result.patients : []);
      setPatients(next);
      setSelectedPatientId(current => next.some(patient => patient.id === current) ? current : "");
      if (selectedPatientId && !next.some(patient => patient.id === selectedPatientId)) {
        setPermissions(null);
        setView("select");
        setError("This patient is no longer connected to your caregiver account.");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load connected patients.");
    } finally {
      setLoadingPatients(false);
      setRefreshing(false);
    }
  }, [selectedPatientId]);

  useEffect(() => { void loadPatients(); }, [loadPatients]);

  useEffect(() => {
    let active = true;
    setPermissions(null);
    if (!selectedPatientId) { setLoadingPermissions(false); return () => { active = false; }; }
    setLoadingPermissions(true);
    void (async () => {
      try {
        const token = await getToken();
        if (!token) throw new Error("Please sign in again.");
        const result = await medicalApi.getPatientMedicalPermissions(token, selectedPatientId);
        if (active) setPermissions(result.permissions);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to verify this patient's medical permissions.");
      } finally {
        if (active) setLoadingPermissions(false);
      }
    })();
    return () => { active = false; };
  }, [selectedPatientId, permissionRefreshKey]);

  const selectPatient = (patientId: string) => {
    setSelectedPatientId(patientId);
    setError("");
    setPermissions(null);
    setView("menu");
  };
  const actions = permissions ? caregiverMedicalActions(permissions) : null;

  if (view === "documents" && selectedPatient && permissions) {
    return <MedicalHelpScreen
      isCaregiver
      patientId={selectedPatient.id}
      patientName={selectedPatient.name}
      caregiverPermissions={permissions}
      onBack={() => setView("menu")}
      onAppointments={() => setView("appointments")}
    />;
  }
  if (view === "appointments" && selectedPatient && permissions) {
    return <DoctorAppointmentsScreen
      isCaregiver
      patientId={selectedPatient.id}
      patientName={selectedPatient.name}
      caregiverPermissions={permissions}
      onBack={() => setView("menu")}
    />;
  }

  return <SafeAreaView style={s.safe}>
    <View style={s.header}>
      <Pressable onPress={view === "menu" ? () => setView("select") : onBack} style={s.back}><Ionicons name="arrow-back" size={23} color={c.green}/><Text style={s.backText}>{view === "menu" ? "Patients" : "Back"}</Text></Pressable>
      <Text style={s.title}>Patient Medical Help</Text>
      <Text style={s.subtitle}>{view === "select" ? "Select a connected patient to continue." : selectedPatient ? `Access for ${selectedPatient.name}` : "Select a connected patient."}</Text>
    </View>
    {view === "select" ? <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadPatients(true)}/>} contentContainerStyle={s.content}>
      {loadingPatients ? <View style={s.notice}><ActivityIndicator color={c.green}/><Text style={s.muted}>Loading connected patients…</Text></View> : null}
      {error ? <View style={s.notice}><Text style={s.error}>{error}</Text><Pressable onPress={() => void loadPatients()}><Text style={s.link}>Retry</Text></Pressable></View> : null}
      {!loadingPatients && !error && patients.length === 0 ? <View style={s.notice}><Text style={s.name}>No connected patients</Text><Text style={s.muted}>Patients appear here after they approve your caregiver connection request.</Text></View> : null}
      {patients.map(patient => <Pressable key={patient.id} onPress={() => selectPatient(patient.id)} style={s.patientCard}><View style={s.avatar}><Ionicons name="person-outline" size={22} color={c.green}/></View><View style={s.flex}><Text style={s.name}>{patient.name}</Text>{patient.email ? <Text style={s.muted}>{patient.email}</Text> : null}</View><Ionicons name="chevron-forward" size={21} color={c.muted}/></Pressable>)}
    </ScrollView> : <ScrollView contentContainerStyle={s.content}>
      {selectedPatient ? <View style={s.patientSummary}><Text style={s.name}>{selectedPatient.name}</Text><Text style={s.muted}>Connected patient · permissions are checked by SmritiCare before every request.</Text></View> : null}
      {loadingPermissions ? <View style={s.notice}><ActivityIndicator color={c.green}/><Text style={s.muted}>Checking medical access…</Text></View> : null}
      {error ? <View style={s.notice}><Text style={s.error}>{error}</Text><Pressable onPress={() => { setError(""); setPermissionRefreshKey(value => value + 1); void loadPatients(true); }}><Text style={s.link}>Retry</Text></Pressable></View> : null}
      {permissions && !loadingPermissions ? <>
        <View style={s.permissionCard}><Text style={s.sectionTitle}>Medical permissions</Text>{permissionRows.map(([key, label]) => <View style={s.permissionRow} key={key}><Text style={s.permissionLabel}>{label}</Text><Text style={[s.permissionState, permissions[key] ? s.allowed : s.denied]}>{permissions[key] ? "Allowed" : "Not allowed"}</Text></View>)}</View>
        <Pressable disabled={!actions?.showDocuments} onPress={() => setView("documents")} style={[s.actionCard, !actions?.showDocuments && s.disabled]}><Ionicons name="folder-open-outline" size={24} color={c.green}/><View style={s.flex}><Text style={s.actionTitle}>Medical documents</Text><Text style={s.muted}>{actions?.canViewDocuments ? "View documents and use only the actions granted below." : actions?.canUploadDocuments ? "Upload access only; current documents stay hidden." : "Patient permission required."}</Text></View><Ionicons name="chevron-forward" size={20} color={c.muted}/></Pressable>
        <Pressable disabled={!actions?.canManageAppointments} onPress={() => setView("appointments")} style={[s.actionCard, !actions?.canManageAppointments && s.disabled]}><Ionicons name="calendar-outline" size={24} color={c.green}/><View style={s.flex}><Text style={s.actionTitle}>Doctor appointments</Text><Text style={s.muted}>{actions?.canManageAppointments ? "View and manage permitted appointment records." : "Appointment permission required."}</Text></View><Ionicons name="chevron-forward" size={20} color={c.muted}/></Pressable>
        {!Object.values(permissions).some(Boolean) ? <Text style={s.noticeText}>The patient has not granted medical access. You can ask them to enable individual permissions in Medical Access.</Text> : null}
      </> : null}
    </ScrollView>}
  </SafeAreaView>;
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.bg },
  header: { padding: 18, backgroundColor: c.card, borderBottomWidth: 1, borderColor: c.border },
  back: { flexDirection: "row", alignItems: "center", gap: 7 },
  backText: { fontSize: 16, color: c.green, fontWeight: "700" },
  title: { fontSize: 25, color: c.text, fontWeight: "800", marginTop: 12 },
  subtitle: { fontSize: 14, color: c.muted, marginTop: 4 },
  content: { padding: 17, paddingBottom: 34, gap: 12 },
  flex: { flex: 1 },
  notice: { padding: 17, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, borderRadius: 16, alignItems: "center", gap: 7 },
  noticeText: { fontSize: 14, color: c.muted, lineHeight: 21, padding: 8 },
  error: { color: c.error, textAlign: "center" },
  link: { color: c.green, fontWeight: "800", marginTop: 7 },
  patientCard: { padding: 14, borderRadius: 16, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, flexDirection: "row", alignItems: "center", gap: 12 },
  avatar: { width: 44, height: 44, borderRadius: 14, backgroundColor: c.pale, alignItems: "center", justifyContent: "center" },
  name: { fontSize: 18, color: c.text, fontWeight: "800" },
  muted: { fontSize: 13, color: c.muted, marginTop: 4 },
  patientSummary: { padding: 17, borderRadius: 16, backgroundColor: c.pale },
  permissionCard: { padding: 16, backgroundColor: c.card, borderRadius: 17, borderWidth: 1, borderColor: c.border },
  sectionTitle: { fontSize: 17, fontWeight: "800", color: c.text, marginBottom: 8 },
  permissionRow: { paddingVertical: 10, borderTopWidth: 1, borderColor: "#EEF0EA", flexDirection: "row", justifyContent: "space-between", gap: 10 },
  permissionLabel: { fontSize: 14, color: c.text, fontWeight: "600" },
  permissionState: { fontSize: 13, fontWeight: "800" },
  allowed: { color: c.green },
  denied: { color: c.muted },
  actionCard: { padding: 15, borderRadius: 16, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, flexDirection: "row", alignItems: "center", gap: 12, minHeight: 74 },
  actionTitle: { fontSize: 16, fontWeight: "800", color: c.text },
  disabled: { opacity: 0.55 },
});
