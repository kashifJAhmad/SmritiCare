import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Modal, NativeModules, Platform, Pressable, RefreshControl, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";
import { getToken, medicalApi, type MobileAppointmentInput } from "../../services/auth";
import type { DoctorAppointment, MedicalPermissionUpdate } from "../../../web/src/api/types";
import { matchesAppointmentFilter, type AppointmentFilter } from "./appointmentFilters";
import { appointmentDateTimeToIso, splitAppointmentDateTime } from "./appointmentDateTime";

type Props = { onBack?: () => void; isCaregiver?: boolean; patientId?: string; patientName?: string; caregiverPermissions?: MedicalPermissionUpdate };
type Form = { doctorName: string; hospitalName: string; specialty: string; appointmentDate: string; appointmentTime: string; address: string; contactNumber: string; notes: string };
type NativeDateTimePicker = { pickDate: (year: number, month: number, day: number) => Promise<string | null>; pickTime: (hour: number, minute: number) => Promise<string | null> };
const picker = NativeModules.MedicalDateTimePicker as NativeDateTimePicker | undefined;
type Filter = AppointmentFilter;
const blank: Form = { doctorName: "", hospitalName: "", specialty: "", appointmentDate: "", appointmentTime: "", address: "", contactNumber: "", notes: "" };
const c = { bg: "#FBF9F1", card: "#FFFFFF", green: "#3F6F45", text: "#1B1C17", muted: "#62665E", border: "#D9DDD4", red: "#A94442" };
const dateLabel = (value: string) => new Date(value).toLocaleString();
const inputValue = (a: DoctorAppointment): Form => {
  const { date: appointmentDate, time: appointmentTime } = splitAppointmentDateTime(a.appointmentDate);
  return { doctorName: a.doctorName, hospitalName: a.hospitalName || "", specialty: a.specialty || "", appointmentDate, appointmentTime, address: a.address || "", contactNumber: a.contactNumber || "", notes: a.notes || "" };
};

export default function DoctorAppointmentsScreen({ onBack, isCaregiver = false, patientId, patientName, caregiverPermissions }: Props) {
  const [items, setItems] = useState<DoctorAppointment[]>([]);
  const [filter, setFilter] = useState<Filter>("Upcoming");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState<Form>(blank);
  const [selected, setSelected] = useState<DoctorAppointment | null>(null);
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const canManage = !isCaregiver || caregiverPermissions?.canManageAppointments === true;

  const load = useCallback(async (refresh = false) => {
    if (isCaregiver && (!patientId || !canManage)) {
      setItems([]); setError(""); setLoading(false); setRefreshing(false); return;
    }
    if (refresh) setRefreshing(true); else setLoading(true);
    setError("");
    try {
      const token = await getToken();
      if (!token) throw new Error("Please sign in again.");
      const response = await medicalApi.listAppointments(token, patientId);
      setItems(response.appointments);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Appointments could not be loaded.");
    } finally { setLoading(false); setRefreshing(false); }
  }, [canManage, isCaregiver, patientId]);

  useEffect(() => { void load(); }, [load]);
  const shown = useMemo(() => items.filter(item => matchesAppointmentFilter(item, filter)).sort((a, b) => Date.parse(a.appointmentDate) - Date.parse(b.appointmentDate)), [items, filter]);
  const openForm = (appointment?: DoctorAppointment) => { setSelected(appointment || null); setForm(appointment ? inputValue(appointment) : blank); setShow(true); };

  const chooseDate = async () => {
    if (!picker) { Alert.alert("Date picker unavailable", "The Android date picker is not available in this app build."); return; }
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(form.appointmentDate);
    const initial = match ? { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) } : (() => { const now = new Date(); return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() }; })();
    try { const value = await picker.pickDate(initial.year, initial.month, initial.day); if (value) setForm(current => ({ ...current, appointmentDate: value })); }
    catch (cause) { Alert.alert("Unable to choose date", cause instanceof Error ? cause.message : "Please try again."); }
  };

  const chooseTime = async () => {
    if (!picker) { Alert.alert("Time picker unavailable", "The Android time picker is not available in this app build."); return; }
    const match = /^(\d{2}):(\d{2})$/.exec(form.appointmentTime);
    const now = new Date();
    const hour = match ? Number(match[1]) : 9;
    const minute = match ? Number(match[2]) : (now.getMinutes() < 30 ? 0 : 30);
    try { const value = await picker.pickTime(hour, minute); if (value) setForm(current => ({ ...current, appointmentTime: value })); }
    catch (cause) { Alert.alert("Unable to choose time", cause instanceof Error ? cause.message : "Please try again."); }
  };

  const save = async () => {
    if (saving) return;
    const appointmentDate = appointmentDateTimeToIso(form.appointmentDate, form.appointmentTime);
    if (!form.doctorName.trim() || !appointmentDate) {
      Alert.alert("Check appointment details", "Doctor name, a valid date, and a valid time are required.");
      return;
    }
    setSaving(true);
    try {
      const token = await getToken();
      if (!token) throw new Error("Please sign in again.");
      const payload: MobileAppointmentInput = {
        ...(!selected && isCaregiver && patientId ? { patientId } : {}),
        doctorName: form.doctorName.trim(),
        appointmentDate,
        hospitalName: form.hospitalName.trim() || null,
        specialty: form.specialty.trim() || null,
        address: form.address.trim() || null,
        contactNumber: form.contactNumber.trim() || null,
        notes: form.notes.trim() || null,
      };
      if (selected) await medicalApi.updateAppointment(token, selected.id, payload);
      else await medicalApi.createAppointment(token, payload);
      setShow(false);
      await load(true);
      Alert.alert("Saved", "Appointment details were saved.");
    } catch (cause) { Alert.alert("Unable to save", cause instanceof Error ? cause.message : "Please try again."); }
    finally { setSaving(false); }
  };

  const cancel = (appointment: DoctorAppointment) => Alert.alert("Cancel appointment?", `Cancel the appointment with ${appointment.doctorName}?`, [
    { text: "Keep", style: "cancel" },
    { text: "Cancel appointment", style: "destructive", onPress: async () => {
      try { const token = await getToken(); if (!token) throw new Error("Please sign in again."); await medicalApi.archiveAppointment(token, appointment.id); await load(true); }
      catch (cause) { Alert.alert("Unable to cancel", cause instanceof Error ? cause.message : "Please retry."); }
    } },
  ]);

  const renderTextField = (label: string, key: Exclude<keyof Form, "appointmentDate" | "appointmentTime">, multiline = false) => <View key={key} style={s.field}>
    <Text style={s.label}>{label}</Text>
    <TextInput value={form[key]} onChangeText={value => setForm(current => ({ ...current, [key]: value }))} placeholder={label} style={[s.input, multiline && s.multiline]} multiline={multiline} textAlignVertical={multiline ? "top" : "center"} keyboardType={key === "contactNumber" ? "phone-pad" : "default"} returnKeyType={multiline ? "default" : "next"}/>
  </View>;

  return <SafeAreaView style={s.safe}>
    <View style={s.header}><Pressable onPress={onBack} style={s.back}><Ionicons name="arrow-back" size={23} color={c.green}/><Text style={s.backText}>Back</Text></Pressable><Text style={s.title}>{isCaregiver ? "Patient Appointments" : "Appointments"}</Text>{patientName ? <Text style={s.sub}>For {patientName}</Text> : null}</View>
    <FlatList data={shown} keyExtractor={item => item.id} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)}/>} contentContainerStyle={s.list} ListHeaderComponent={<>
      <Text style={s.heading}>Doctor appointments</Text><Text style={s.sub}>Keep upcoming visits and clinic details together.</Text>
      {canManage ? <Pressable style={s.add} onPress={() => openForm()}><Ionicons name="add-circle-outline" size={22} color="#FFFFFF"/><Text style={s.addText}>Add appointment</Text></Pressable> : null}
      <View style={s.filters}>{(["Upcoming", "Today", "Past", "Cancelled"] as Filter[]).map(value => <Pressable key={value} onPress={() => setFilter(value)} style={[s.chip, filter === value && s.chipOn]}><Text style={[s.chipText, filter === value && s.chipTextOn]}>{value}</Text></Pressable>)}</View>
      {loading ? <View style={s.notice}><ActivityIndicator color={c.green}/><Text style={s.sub}>Loading appointments…</Text></View> : null}
      {error ? <View style={s.notice}><Text style={s.error}>{error}</Text><Pressable onPress={() => void load()}><Text style={s.retry}>Retry</Text></Pressable></View> : null}
      {!canManage && isCaregiver ? <Text style={s.noticeText}>The patient has not granted appointment management access.</Text> : null}
    </>} ListEmptyComponent={!loading && !error && canManage ? <Text style={s.empty}>No {filter.toLowerCase()} appointments.</Text> : null} renderItem={({ item }) => <View style={s.card}>
      <View style={s.cardHead}><Text style={s.doctor}>{item.doctorName}</Text><Text style={[s.status, item.status === "CANCELLED" && s.cancelled]}>{item.status}</Text></View>
      <Text style={s.date}>{dateLabel(item.appointmentDate)}</Text>{item.hospitalName ? <Text style={s.meta}>{item.hospitalName}</Text> : null}{item.specialty ? <Text style={s.meta}>{item.specialty}</Text> : null}{item.address ? <Text style={s.meta}>{item.address}</Text> : null}{item.contactNumber ? <Text style={s.meta}>{item.contactNumber}</Text> : null}{item.notes ? <Text style={s.notes}>{item.notes}</Text> : null}
      {canManage ? <View style={s.actions}><Pressable onPress={() => openForm(item)}><Text style={s.action}>Edit</Text></Pressable>{item.status !== "CANCELLED" ? <Pressable onPress={() => cancel(item)}><Text style={[s.action, s.dangerText]}>Cancel visit</Text></Pressable> : null}</View> : null}
    </View>}/>

    <Modal visible={show} animationType="slide" onRequestClose={() => !saving && setShow(false)}><SafeAreaView style={s.safe}><KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={s.flex}>
      <View style={s.modalHeader}><Pressable disabled={saving} onPress={() => setShow(false)}><Text style={s.backText}>Close</Text></Pressable><Text style={s.title}>{selected ? "Edit visit" : "New visit"}</Text><View style={s.headerSpacer}/></View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.form}>
        <Text style={s.formIntro}>Appointment details</Text>
        {renderTextField("Doctor name *", "doctorName")}
        {renderTextField("Hospital or clinic", "hospitalName")}
        {renderTextField("Specialty", "specialty")}
        <View style={s.field}><Text style={s.label}>Appointment date *</Text><Pressable accessibilityRole="button" onPress={() => void chooseDate()} style={s.pickerButton}><Ionicons name="calendar-outline" size={20} color={c.green}/><Text style={form.appointmentDate ? s.pickerValue : s.pickerPlaceholder}>{form.appointmentDate || "Select a date"}</Text><Ionicons name="chevron-down" size={18} color={c.muted}/></Pressable></View>
        <View style={s.field}><Text style={s.label}>Appointment time *</Text><Pressable accessibilityRole="button" onPress={() => void chooseTime()} style={s.pickerButton}><Ionicons name="time-outline" size={20} color={c.green}/><Text style={form.appointmentTime ? s.pickerValue : s.pickerPlaceholder}>{form.appointmentTime || "Select a time"}</Text><Ionicons name="chevron-down" size={18} color={c.muted}/></Pressable></View>
        {renderTextField("Address", "address")}{renderTextField("Contact number", "contactNumber")}{renderTextField("Notes", "notes", true)}
        <Pressable disabled={saving} onPress={() => void save()} style={[s.add, s.save, saving && s.disabled]}>{saving ? <ActivityIndicator color="#FFFFFF"/> : <Text style={s.addText}>Save appointment</Text>}</Pressable>
      </ScrollView>
    </KeyboardAvoidingView></SafeAreaView></Modal>
  </SafeAreaView>;
}

const s = StyleSheet.create({ safe:{flex:1,backgroundColor:c.bg}, flex:{flex:1}, header:{padding:16,backgroundColor:c.card,borderBottomWidth:1,borderColor:c.border}, back:{flexDirection:"row",alignItems:"center",gap:6}, backText:{fontSize:16,color:c.green,fontWeight:"700"}, title:{fontSize:22,fontWeight:"800",color:c.text,marginTop:9}, sub:{color:c.muted,fontSize:14,marginTop:4}, list:{padding:18,paddingBottom:36,flexGrow:1}, heading:{fontSize:25,fontWeight:"800",color:c.text,marginTop:10}, add:{backgroundColor:c.green,borderRadius:14,minHeight:52,flexDirection:"row",gap:9,alignItems:"center",justifyContent:"center",padding:12,marginTop:15}, addText:{color:"#FFFFFF",fontSize:16,fontWeight:"800"}, filters:{flexDirection:"row",flexWrap:"wrap",gap:8,marginVertical:16}, chip:{borderWidth:1,borderColor:c.border,borderRadius:20,paddingHorizontal:13,paddingVertical:9,backgroundColor:c.card}, chipOn:{backgroundColor:c.green,borderColor:c.green}, chipText:{color:c.text,fontWeight:"600"}, chipTextOn:{color:"#FFFFFF"}, notice:{padding:16,alignItems:"center",gap:8}, noticeText:{padding:16,color:c.muted}, error:{color:c.red,textAlign:"center"}, retry:{color:c.green,fontWeight:"800",marginTop:8}, empty:{textAlign:"center",color:c.muted,padding:30}, card:{backgroundColor:c.card,borderWidth:1,borderColor:c.border,borderRadius:18,padding:16,marginBottom:12}, cardHead:{flexDirection:"row",justifyContent:"space-between",gap:8}, doctor:{fontSize:19,fontWeight:"800",color:c.text,flex:1}, status:{fontSize:12,fontWeight:"800",color:c.green}, cancelled:{color:c.red}, date:{fontSize:15,fontWeight:"700",color:c.green,marginTop:9}, meta:{fontSize:14,color:c.muted,marginTop:5}, notes:{fontSize:14,color:c.text,marginTop:8}, actions:{flexDirection:"row",gap:22,marginTop:14}, action:{fontWeight:"800",color:c.green,fontSize:15}, dangerText:{color:c.red}, modalHeader:{minHeight:58,backgroundColor:c.card,borderBottomWidth:1,borderColor:c.border,paddingHorizontal:16,flexDirection:"row",alignItems:"center",justifyContent:"space-between"}, headerSpacer:{width:40}, form:{padding:20,gap:10}, formIntro:{fontSize:21,fontWeight:"800",color:c.text,marginBottom:8}, field:{marginBottom:7}, label:{fontWeight:"700",color:c.text,marginBottom:6}, input:{backgroundColor:c.card,borderWidth:1,borderColor:c.border,borderRadius:12,paddingHorizontal:13,paddingVertical:12,fontSize:16,color:c.text,minHeight:48}, multiline:{minHeight:95,paddingTop:12,textAlignVertical:"top"}, pickerButton:{backgroundColor:c.card,borderWidth:1,borderColor:c.border,borderRadius:12,minHeight:50,paddingHorizontal:14,flexDirection:"row",alignItems:"center",gap:10}, pickerValue:{flex:1,color:c.text,fontSize:16}, pickerPlaceholder:{flex:1,color:c.muted,fontSize:16}, save:{marginTop:15}, disabled:{opacity:0.65} });
