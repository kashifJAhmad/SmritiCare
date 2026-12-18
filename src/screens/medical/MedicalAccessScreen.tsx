import React, { useCallback, useEffect, useState } from "react";
import { Alert, FlatList, Pressable, RefreshControl, SafeAreaView, StyleSheet, Switch, Text, View } from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";
import { getToken, medicalApi } from "../../services/auth";
import type { MedicalAccessGrant, MedicalPermissionUpdate } from "../../../web/src/api/types";

type Props = { onBack?: () => void };
const permissions: Array<[keyof MedicalPermissionUpdate, string, string]> = [
  ["canViewDocuments", "View documents", "See medical document details."],
  ["canUploadDocuments", "Upload documents", "Add documents for the patient."],
  ["canDownloadDocuments", "Download documents", "Open private document links."],
  ["canManageAppointments", "Manage appointments", "Create and update appointments."],
  ["canDeleteDocuments", "Archive documents", "Hide documents from the active list."],
];
const empty: MedicalPermissionUpdate = { canViewDocuments: false, canUploadDocuments: false, canDownloadDocuments: false, canManageAppointments: false, canDeleteDocuments: false };

export default function MedicalAccessScreen({ onBack }: Props) {
  const [rows, setRows] = useState<MedicalAccessGrant[]>([]);
  const [drafts, setDrafts] = useState<Record<string, MedicalPermissionUpdate>>({});
  const [loading, setLoading] = useState(true); const [refreshing, setRefreshing] = useState(false); const [error, setError] = useState(""); const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(async (refresh = false) => { refresh ? setRefreshing(true) : setLoading(true); setError(""); try { const token = await getToken(); if (!token) throw new Error("Please sign in again."); const result = await medicalApi.getMedicalAccess(token); setRows(result.caregivers); setDrafts(Object.fromEntries(result.caregivers.map(x => [x.caregiver.id, { ...(x.active ? x.permissions : empty) }]))); } catch (e) { setError(e instanceof Error ? e.message : "Could not load medical access."); } finally { setLoading(false); setRefreshing(false); } }, []);
  useEffect(() => { void load(); }, [load]);
  const save = async (row: MedicalAccessGrant, confirmed = false) => {
    const draft = drafts[row.caregiver.id] ?? empty;
    if (!row.active && !confirmed) {
      const selected = permissions.filter(([key]) => draft[key]).map(([, label]) => label);
      Alert.alert(
        "Grant medical access?",
        `${row.caregiver.fullName} will be allowed to: ${selected.length ? selected.join(", ") : "nothing (all permissions remain off)"}. You can change or revoke this access later.`,
        [
          { text: "Review", style: "cancel" },
          { text: "Grant access", onPress: () => void save(row, true) },
        ],
      );
      return;
    }
    setBusy(row.caregiver.id);
    try {
      const token = await getToken();
      if (!token) throw new Error("Please sign in again.");
      if (row.active) await medicalApi.updateMedicalAccess(token, row.caregiver.id, draft);
      else await medicalApi.grantMedicalAccess(token, row.caregiver.id, draft);
      await load(true);
      Alert.alert("Permissions saved", `Medical access for ${row.caregiver.fullName} was updated.`);
    } catch (e) {
      Alert.alert("Could not save permissions", e instanceof Error ? e.message : "Please retry.");
    } finally {
      setBusy(null);
    }
  };
  const revoke = (row: MedicalAccessGrant) => Alert.alert("Revoke medical access?", `${row.caregiver.fullName} will no longer receive new medical access. Previously issued short-lived links may remain usable until they expire.`, [{ text: "Keep access", style: "cancel" }, { text: "Revoke", style: "destructive", onPress: async () => { setBusy(row.caregiver.id); try { const token = await getToken(); if (!token) throw new Error("Please sign in again."); await medicalApi.revokeMedicalAccess(token, row.caregiver.id); await load(true); } catch (e) { Alert.alert("Could not revoke access", e instanceof Error ? e.message : "Please retry."); } finally { setBusy(null); } } }]);
  return <SafeAreaView style={s.safe}><View style={s.header}><Pressable onPress={onBack} style={s.back}><Ionicons name="arrow-back" size={23} color="#3F6F45"/><Text style={s.backText}>Back</Text></Pressable><Text style={s.title}>Medical Access</Text></View><FlatList data={rows} keyExtractor={x => x.caregiver.id} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)}/>} contentContainerStyle={s.content} ListHeaderComponent={<><Text style={s.heading}>Connected caregivers</Text><Text style={s.muted}>Choose exactly what each connected caregiver may do with medical information.</Text>{loading && <Text style={s.notice}>Loading permissions…</Text>}{!!error && <View style={s.notice}><Text style={s.error}>{error}</Text><Pressable onPress={() => void load()}><Text style={s.link}>Retry</Text></Pressable></View>}{!loading && !error && rows.length === 0 && <Text style={s.notice}>No connected caregivers are available.</Text>}</>} renderItem={({ item }) => { const draft = drafts[item.caregiver.id] ?? empty; return <View style={s.card}><Text style={s.name}>{item.caregiver.fullName}</Text><Text style={s.muted}>{item.caregiver.email} · {item.active ? "Access active" : "No active medical access"}</Text>{item.grantedAt && <Text style={s.date}>Granted {new Date(item.grantedAt).toLocaleDateString()}</Text>}{permissions.map(([key,label,description]) => <View key={key} style={s.permission}><View style={s.copy}><Text style={s.label}>{label}</Text><Text style={s.muted}>{description}</Text></View><Switch value={draft[key]} onValueChange={value => setDrafts(prev => ({ ...prev, [item.caregiver.id]: { ...draft, [key]: value } }))} disabled={!!busy}/></View>)}<Pressable style={s.primary} disabled={!!busy} onPress={() => void save(item)}><Text style={s.primaryText}>{busy === item.caregiver.id ? "Saving…" : item.active ? "Save permissions" : "Grant selected access"}</Text></Pressable>{item.active && <Pressable style={s.danger} disabled={!!busy} onPress={() => revoke(item)}><Text style={s.dangerText}>Revoke access</Text></Pressable>}</View>; }}/></SafeAreaView>;
}
const s=StyleSheet.create({safe:{flex:1,backgroundColor:"#FBF9F1"},header:{padding:16,backgroundColor:"white",borderBottomWidth:1,borderColor:"#D9DDD4"},back:{flexDirection:"row",alignItems:"center",gap:8},backText:{fontSize:17,fontWeight:"700",color:"#3F6F45"},title:{fontSize:25,fontWeight:"800",color:"#1B1C17",marginTop:10},content:{padding:16,paddingBottom:32},heading:{fontSize:22,fontWeight:"800",color:"#1B1C17"},muted:{color:"#62665E",fontSize:14,marginTop:4},notice:{padding:16,marginTop:12,backgroundColor:"white",borderRadius:14,color:"#62665E"},error:{color:"#9B3F32"},link:{color:"#3F6F45",fontWeight:"700",marginTop:8},card:{backgroundColor:"white",padding:16,borderRadius:18,borderWidth:1,borderColor:"#D9DDD4",marginTop:14},name:{fontSize:19,fontWeight:"800",color:"#1B1C17"},date:{fontSize:13,color:"#62665E",marginTop:6},permission:{paddingVertical:10,borderBottomWidth:1,borderColor:"#EEF0EA",flexDirection:"row",alignItems:"center",gap:8},copy:{flex:1},label:{fontWeight:"700",fontSize:15,color:"#1B1C17"},primary:{backgroundColor:"#3F6F45",padding:14,borderRadius:12,alignItems:"center",marginTop:14},primaryText:{color:"white",fontWeight:"800"},danger:{alignItems:"center",padding:12,marginTop:6},dangerText:{color:"#9B3F32",fontWeight:"700"}});
