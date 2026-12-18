import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Linking,
  Modal,
  NativeModules,
  Pressable,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { AuthRequestError, getToken, medicalApi, type MobileMedicalDocumentUpload } from "../../services/auth";
import type { MedicalDocument, MedicalPermissionUpdate } from "../../../web/src/api/types";
import { validateMedicalDocumentFile, type MedicalPickerFile } from "./medicalDocumentValidation";
import Ionicons from "react-native-vector-icons/Ionicons";

type Props = {
  onBack?: () => void;
  onAppointments?: () => void;
  onMedicalAccess?: () => void;
  patientId?: string;
  patientName?: string;
  isCaregiver?: boolean;
  caregiverPermissions?: MedicalPermissionUpdate;
};
type MedicalFile = MedicalPickerFile;
type DocumentForm = { title: string; documentType: string; doctorName: string; hospitalName: string; documentDate: string; notes: string };
type PickerModule = { pickMedicalDocument: () => Promise<MedicalFile | null> };
const picker = NativeModules.MedicalDocumentPicker as PickerModule | undefined;
const colors = { bg: "#FBF9F1", card: "#FFFFFF", green: "#176B35", pale: "#E9F3E8", text: "#1B1C17", muted: "#62665E", border: "#D9DDD4", red: "#A44135" };
const categories = ["Prescription", "Lab Report", "Blood Report", "X-Ray", "MRI", "CT Scan", "Discharge Summary", "Medical Certificate", "Vaccination Record", "Other"];
const emptyForm: DocumentForm = { title: "", documentType: "Prescription", doctorName: "", hospitalName: "", documentDate: "", notes: "" };

function message(error: unknown, fallback: string) { return error instanceof Error && error.message ? error.message : fallback; }
function formatBytes(bytes: number) { return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`; }
function formatDate(value?: string | null) { if (!value) return "Date not provided"; const date = new Date(value); return Number.isNaN(date.getTime()) ? "Date not provided" : date.toLocaleDateString(); }

export default function MedicalHelpScreen({ onBack, onAppointments, onMedicalAccess, patientId, patientName, isCaregiver = false, caregiverPermissions }: Props) {
  const [documents, setDocuments] = useState<MedicalDocument[]>([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selected, setSelected] = useState<MedicalFile | null>(null);
  const [form, setForm] = useState<DocumentForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [detail, setDetail] = useState<MedicalDocument | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [previewUrl, setPreviewUrl] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewBusy, setPreviewBusy] = useState(false);
  const canViewDocuments = !isCaregiver || caregiverPermissions?.canViewDocuments === true;
  const canUploadDocuments = !isCaregiver || caregiverPermissions?.canUploadDocuments === true;
  const canDownloadDocuments = !isCaregiver || caregiverPermissions?.canDownloadDocuments === true;
  const canArchiveDocuments = !isCaregiver || caregiverPermissions?.canDeleteDocuments === true;

  const load = useCallback(async (refresh = false) => {
    refresh ? setRefreshing(true) : setLoading(true); setError("");
    if (isCaregiver && !canViewDocuments) {
      setDocuments([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try { const token = await getToken(); if (!token) throw new Error("Please sign in again to view medical documents."); const result = await medicalApi.listDocuments(token, patientId); setDocuments(result.documents); }
    catch (e) { setError(message(e, "Could not load documents.")); }
    finally { setLoading(false); setRefreshing(false); }
  }, [canViewDocuments, isCaregiver, patientId]);
  useEffect(() => { void load(); }, [load]);
  const visibleCategories = useMemo(() => ["All", ...Array.from(new Set(documents.map(d => d.documentType)))], [documents]);
  const filtered = useMemo(() => documents
    .filter(d => (category === "All" || d.documentType === category) && d.title.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)), [documents, category, query]);

  const beginUpload = () => { setForm(emptyForm); setSelected(null); setFormOpen(true); };
  const chooseFile = async () => {
    if (!picker) { Alert.alert("File picker unavailable", "This app build does not include the Android document picker yet."); return; }
    try { const file = await picker.pickMedicalDocument(); if (!file) return; validateMedicalDocumentFile(file); setSelected(file); if (!form.title) setForm(current => ({ ...current, title: file.name.replace(/\.[^.]+$/, "") })); }
    catch (e) { if (!String((e as Error)?.message || "").toLowerCase().includes("cancel")) Alert.alert("Unable to select document", message(e, "Please choose a PDF, JPEG, or PNG document.")); }
  };
  const submitUpload = async () => {
    if (saving) return;
    if (!selected) { Alert.alert("Choose a document", "Select a PDF, JPEG, or PNG file first."); return; }
    try { validateMedicalDocumentFile(selected); } catch (e) { Alert.alert("Check the selected file", message(e, "The file is not supported.")); return; }
    if (!form.title.trim()) { Alert.alert("Add a title", "Enter a title for this medical document."); return; }
    if (form.documentDate.trim() && Number.isNaN(new Date(form.documentDate.trim()).getTime())) { Alert.alert("Check the date", "Enter a valid date, for example 2026-12-17."); return; }
    setSaving(true);
    try {
      const token = await getToken(); if (!token) throw new Error("Please sign in again before uploading.");
      const input: MobileMedicalDocumentUpload = { patientId: isCaregiver ? patientId : undefined, file: { uri: selected.uri, name: selected.name, type: selected.type }, title: form.title.trim(), documentType: form.documentType, doctorName: form.doctorName.trim() || undefined, hospitalName: form.hospitalName.trim() || undefined, documentDate: form.documentDate.trim() || undefined, notes: form.notes.trim() || undefined };
      await medicalApi.uploadDocument(token, input); setFormOpen(false); setSelected(null); setForm(emptyForm); Alert.alert("Document uploaded", "Your medical document was saved securely."); await load(true);
    } catch (e) {
      if (e instanceof AuthRequestError) {
        console.warn("[MedicalUpload] Request failed", {
          status: e.status,
          method: e.diagnostics?.method || "POST",
          endpoint: e.diagnostics?.endpoint || "/api/medical/documents/upload",
          responseContentType: e.diagnostics?.responseContentType,
          responseSource: e.diagnostics?.responseSource,
          responseBody: e.diagnostics?.responseBody,
          fileSize: selected.size,
          mimeType: selected.type,
          errorCode: e.code,
        });
      }
      Alert.alert("Upload failed", message(e, "The document could not be uploaded. Your details are still here; please retry."));
    }
    finally { setSaving(false); }
  };

  const openDetail = async (item: MedicalDocument) => {
    setBusyId(item.id);
    try { const token = await getToken(); if (!token) throw new Error("Please sign in again."); const result = await medicalApi.getDocument(token, item.id); setDetail(result.document); setForm({ title: result.document.title, documentType: result.document.documentType, doctorName: result.document.doctorName || "", hospitalName: result.document.hospitalName || "", documentDate: result.document.documentDate ? result.document.documentDate.slice(0, 10) : "", notes: result.document.notes || "" }); setEditMode(false); }
    catch (e) { Alert.alert("Unable to open document", message(e, "Please retry.")); }
    finally { setBusyId(null); }
  };
  const saveMetadata = async () => {
    if (!detail || saving) return;
    if (!form.title.trim()) { Alert.alert("Add a title", "Document title is required."); return; }
    if (form.documentDate.trim() && Number.isNaN(new Date(form.documentDate.trim()).getTime())) { Alert.alert("Check the date", "Enter a valid date, for example 2026-12-17."); return; }
    setSaving(true);
    try { const token = await getToken(); if (!token) throw new Error("Please sign in again."); const result = await medicalApi.updateDocument(token, detail.id, { title: form.title.trim(), documentType: form.documentType, doctorName: form.doctorName.trim() || null, hospitalName: form.hospitalName.trim() || null, documentDate: form.documentDate.trim() || null, notes: form.notes.trim() || null }); setDetail(result.document); setEditMode(false); await load(true); Alert.alert("Changes saved", "Document details were updated."); }
    catch (e) { Alert.alert("Unable to save changes", message(e, "Please retry.")); }
    finally { setSaving(false); }
  };
  const preview = async () => {
    if (!detail) return;
    setPreviewBusy(true);
    try {
      const token = await getToken(); if (!token) throw new Error("Please sign in again.");
      const result = await medicalApi.getDocumentDownloadUrl(token, detail.id);
      if (detail.mimeType === "application/pdf") {
        await Linking.openURL(result.url);
      } else { setPreviewUrl(result.url); setPreviewOpen(true); }
    } catch (e) { Alert.alert("Unable to open document", `${message(e, "The secure document link could not be created.")} Retry to request a fresh link.`); }
    finally { setPreviewBusy(false); }
  };
  const archive = (item: MedicalDocument) => Alert.alert("Archive document?", "This hides the document from the active list. The stored file is not immediately deleted.", [{ text: "Cancel", style: "cancel" }, { text: "Archive", style: "destructive", onPress: async () => { setBusyId(item.id); try { const token = await getToken(); if (!token) throw new Error("Please sign in again."); await medicalApi.deleteDocument(token, item.id); if (detail?.id === item.id) setDetail(null); await load(true); } catch (e) { Alert.alert("Unable to archive", message(e, "Please retry.")); } finally { setBusyId(null); } } }]);

  const renderField = (label: string, value: string, key: keyof DocumentForm, multiline = false, placeholder?: string) => <View style={styles.field} key={key}><Text style={styles.label}>{label}</Text><TextInput value={value} onChangeText={text => setForm(current => ({ ...current, [key]: text }))} placeholder={placeholder || label} placeholderTextColor="#8A8F86" style={[styles.input, multiline && styles.multiline]} multiline={multiline} textAlignVertical={multiline ? "top" : "center"} returnKeyType={multiline ? "default" : "next"} /></View>;
  const renderMetadataFields = () => <>
    {renderField("Document title *", form.title, "title")}
    <View style={styles.field}><Text style={styles.label}>Document type *</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryRow}>{categories.map(value => <Pressable key={value} onPress={() => setForm(current => ({ ...current, documentType: value }))} style={[styles.chip, form.documentType === value && styles.chipOn]}><Text style={[styles.chipText, form.documentType === value && styles.chipTextOn]}>{value}</Text></Pressable>)}</ScrollView></View>
    {renderField("Doctor name", form.doctorName, "doctorName", false, "Optional")}
    {renderField("Hospital or clinic", form.hospitalName, "hospitalName", false, "Optional")}
    {renderField("Document date", form.documentDate, "documentDate", false, "YYYY-MM-DD (optional)")}
    {renderField("Notes", form.notes, "notes", true, "Optional notes")}
  </>;

  return <SafeAreaView style={styles.safe}>
    <View style={styles.header}><Pressable onPress={onBack} style={styles.back}><Ionicons name="arrow-back" size={24} color={colors.green}/><Text style={styles.backText}>Back</Text></Pressable><View style={styles.headerRow}><View><Text style={styles.title}>{isCaregiver ? "Patient Medical Help" : "Medical Help"}</Text><Text style={styles.headerSub}>{isCaregiver && patientName ? `For ${patientName}` : "Your health documents"}</Text></View>{canUploadDocuments ? <Pressable onPress={beginUpload} style={styles.uploadHeader} accessibilityRole="button" accessibilityLabel="Upload medical document"><Ionicons name="add" size={22} color="white"/><Text style={styles.uploadHeaderText}>Upload</Text></Pressable> : null}</View></View>
    <FlatList data={filtered} keyExtractor={x => x.id} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={colors.green}/>} contentContainerStyle={styles.content} ListHeaderComponent={<>
      <View style={styles.summary}><View style={styles.summaryIcon}><Ionicons name="folder-open-outline" size={28} color={colors.green}/></View><View style={styles.flex}><Text style={styles.summaryLabel}>SAVED DOCUMENTS</Text><Text style={styles.summaryCount}>{documents.length}</Text></View><Text style={styles.summaryCaption}>private to your care</Text></View>
      {(onAppointments || onMedicalAccess) ? <View style={styles.quickLinks}>{onAppointments ? <Pressable onPress={onAppointments} style={styles.quickLink}><Ionicons name="calendar-outline" size={19} color={colors.green}/><Text style={styles.quickLinkText}>Appointments</Text></Pressable> : null}{onMedicalAccess ? <Pressable onPress={onMedicalAccess} style={styles.quickLink}><Ionicons name="people-outline" size={19} color={colors.green}/><Text style={styles.quickLinkText}>Caregiver access</Text></Pressable> : null}</View> : null}
      <Text style={styles.heading}>{isCaregiver ? "Patient Medical Documents" : "My Medical Documents"}</Text><Text style={styles.sub}>{isCaregiver ? "Only documents allowed by this patient's medical permissions are shown." : "Prescriptions and reports saved to your account."}</Text>
      {isCaregiver && !canViewDocuments ? <View style={styles.notice}><Text style={styles.cardTitle}>Document viewing is not enabled</Text><Text style={styles.sub}>{canUploadDocuments ? "You may upload a document for this patient, but their existing documents remain private to you." : "Ask the patient to grant document viewing permission before opening medical records."}</Text></View> : null}
      <TextInput value={query} onChangeText={setQuery} placeholder="Search by title" placeholderTextColor="#8A8F86" style={styles.search} accessibilityLabel="Search documents"/>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>{visibleCategories.map(c => <Pressable key={c} onPress={() => setCategory(c)} style={[styles.chip, category === c && styles.chipOn]}><Text style={[styles.chipText, category === c && styles.chipTextOn]}>{c}</Text></Pressable>)}</ScrollView>
      <View style={styles.sectionHead}><Text style={styles.sectionTitle}>Recently uploaded</Text><Text style={styles.count}>{filtered.length}</Text></View>
      {loading && <View style={styles.notice}><ActivityIndicator color={colors.green}/><Text style={styles.sub}>Loading your documents…</Text></View>}
      {error ? <View style={styles.notice}><Text style={styles.error}>{error}</Text><Pressable onPress={() => void load()}><Text style={styles.retry}>Try again</Text></Pressable></View> : null}
      {!loading && !error && canViewDocuments && documents.length === 0 ? <View style={styles.notice}><Ionicons name="document-text-outline" size={30} color={colors.green}/><Text style={styles.cardTitle}>No documents yet</Text><Text style={styles.sub}>Upload a prescription or medical report to keep it with your care information.</Text>{canUploadDocuments ? <Pressable onPress={beginUpload} style={styles.primaryButton}><Text style={styles.primaryText}>Upload first document</Text></Pressable> : null}</View> : null}
      {!loading && !error && documents.length > 0 && filtered.length === 0 ? <View style={styles.notice}><Text style={styles.cardTitle}>No matching documents</Text><Text style={styles.sub}>Try another title or category.</Text></View> : null}
    </>} renderItem={({ item }) => <Pressable accessibilityRole="button" onPress={() => canViewDocuments && void openDetail(item)} style={styles.card}><View style={styles.cardTop}><View style={styles.fileIcon}><Ionicons name={item.mimeType === "application/pdf" ? "document-text-outline" : "image-outline"} size={25} color={colors.green}/></View><View style={styles.flex}><Text style={styles.cardTitle} numberOfLines={2}>{item.title}</Text><Text style={styles.sub}>{item.documentType}</Text><Text style={styles.meta}>{item.doctorName || "Doctor not specified"}{item.hospitalName ? ` · ${item.hospitalName}` : ""}</Text></View><Ionicons name="chevron-forward" size={21} color={colors.muted}/></View><View style={styles.cardFooter}><Text style={styles.dateLabel}>{formatDate(item.documentDate)} · Added {formatDate(item.createdAt)}</Text><Text style={styles.mime}>{item.mimeType === "application/pdf" ? "PDF" : item.mimeType.split("/")[1]?.toUpperCase()}</Text></View><View style={styles.actions}>{canViewDocuments ? <Pressable disabled={busyId === item.id} onPress={event => { event.stopPropagation(); void openDetail(item); }} style={styles.action}><Text style={styles.actionText}>{busyId === item.id ? "Opening…" : "Details"}</Text></Pressable> : null}{canArchiveDocuments ? <Pressable disabled={busyId === item.id} onPress={event => { event.stopPropagation(); archive(item); }} style={[styles.action, styles.secondaryAction]}><Text style={styles.actionText}>Archive</Text></Pressable> : null}</View></Pressable>} />

    <Modal visible={formOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => !saving && setFormOpen(false)}><SafeAreaView style={styles.modalSafe}><View style={styles.modalHeader}><Pressable disabled={saving} onPress={() => setFormOpen(false)}><Text style={styles.cancelText}>Cancel</Text></Pressable><Text style={styles.modalTitle}>Upload document</Text><View style={{ width: 52 }}/></View><ScrollView contentContainerStyle={styles.formContent} keyboardShouldPersistTaps="handled"><Text style={styles.formIntro}>Add a prescription or report. Documents are uploaded securely to your account.</Text>
      <View style={styles.fileBox}><Ionicons name="document-attach-outline" size={28} color={colors.green}/><View style={styles.flex}><Text style={styles.label}>{selected ? selected.name : "Select a file"}</Text><Text style={styles.sub}>{selected ? `${selected.type.replace("image/", "").toUpperCase()} · ${formatBytes(selected.size)}` : "PDF, JPEG, or PNG · up to 20 MB"}</Text></View><Pressable onPress={() => void chooseFile()} style={styles.fileButton}><Text style={styles.fileButtonText}>{selected ? "Replace" : "Choose"}</Text></Pressable>{selected ? <Pressable accessibilityLabel="Remove selected file" onPress={() => setSelected(null)} style={styles.removeFile}><Ionicons name="close-circle" size={23} color={colors.muted}/></Pressable> : null}</View>
      {renderMetadataFields()}
      <Pressable disabled={saving} onPress={() => void submitUpload()} style={[styles.primaryButton, saving && styles.disabled]}>{saving ? <ActivityIndicator color="white"/> : <Ionicons name="cloud-upload-outline" size={19} color="white"/>}<Text style={styles.primaryText}>{saving ? "Uploading securely…" : "Upload document"}</Text></Pressable><Text style={styles.securityNote}>Private medical documents are only available to accounts authorized by you.</Text>
    </ScrollView></SafeAreaView></Modal>

    <Modal visible={!!detail} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => { setDetail(null); setEditMode(false); }}><SafeAreaView style={styles.modalSafe}><View style={styles.modalHeader}><Pressable onPress={() => { setDetail(null); setEditMode(false); }}><Text style={styles.cancelText}>Close</Text></Pressable><Text style={styles.modalTitle}>{editMode ? "Edit details" : "Document details"}</Text>{detail && !editMode && canViewDocuments ? <Pressable onPress={() => setEditMode(true)}><Text style={styles.cancelText}>Edit</Text></Pressable> : <View style={{ width: 32 }}/>}</View>{detail ? <ScrollView contentContainerStyle={styles.formContent} keyboardShouldPersistTaps="handled">{editMode ? renderMetadataFields() : <>
        <View style={styles.detailHero}><View style={styles.fileIcon}><Ionicons name={detail.mimeType === "application/pdf" ? "document-text-outline" : "image-outline"} size={28} color={colors.green}/></View><Text style={styles.detailTitle}>{detail.title}</Text><Text style={styles.sub}>{detail.documentType} · {detail.mimeType === "application/pdf" ? "PDF" : detail.mimeType.split("/")[1]?.toUpperCase()}</Text></View>
        <DetailRow label="Doctor" value={detail.doctorName || "Not specified"}/><DetailRow label="Hospital or clinic" value={detail.hospitalName || "Not specified"}/><DetailRow label="Document date" value={formatDate(detail.documentDate)}/><DetailRow label="Added" value={formatDate(detail.createdAt)}/><DetailRow label="Notes" value={detail.notes || "No notes"}/>
      </>}
      {editMode ? <Pressable disabled={saving} onPress={() => void saveMetadata()} style={[styles.primaryButton, saving && styles.disabled]}>{saving ? <ActivityIndicator color="white"/> : <Ionicons name="save-outline" size={19} color="white"/>}<Text style={styles.primaryText}>{saving ? "Saving…" : "Save changes"}</Text></Pressable> : <>
        {canDownloadDocuments ? <Pressable disabled={previewBusy} onPress={() => void preview()} style={[styles.primaryButton, previewBusy && styles.disabled]}>{previewBusy ? <ActivityIndicator color="white"/> : <Ionicons name="eye-outline" size={19} color="white"/>}<Text style={styles.primaryText}>{previewBusy ? "Preparing secure view…" : detail.mimeType === "application/pdf" ? "Open PDF" : "Preview image"}</Text></Pressable> : <Text style={styles.securityNote}>Download access has not been granted for this document.</Text>}
        {canArchiveDocuments ? <Pressable onPress={() => archive(detail)} style={styles.archiveButton}><Ionicons name="archive-outline" size={19} color={colors.red}/><Text style={styles.archiveText}>Archive document</Text></Pressable> : null}
      </>}</ScrollView> : null}</SafeAreaView></Modal>

    <Modal visible={previewOpen} animationType="fade" onRequestClose={() => { setPreviewOpen(false); setPreviewUrl(""); }}><SafeAreaView style={styles.previewSafe}><View style={styles.modalHeader}><Pressable onPress={() => { setPreviewOpen(false); setPreviewUrl(""); }}><Text style={styles.cancelText}>Close</Text></Pressable><Text style={styles.modalTitle}>Private preview</Text><View style={{ width: 40 }}/></View>{previewUrl ? <Image source={{ uri: previewUrl }} resizeMode="contain" style={styles.previewImage} onError={() => Alert.alert("Preview unavailable", "The secure link may have expired. Close and try again to request a fresh link.")}/> : null}<Text style={styles.securityNote}>This is a temporary private link. It is not saved to your device by SmritiCare.</Text></SafeAreaView></Modal>
  </SafeAreaView>;
}

function DetailRow({ label, value }: { label: string; value: string }) { return <View style={styles.detailRow}><Text style={styles.detailLabel}>{label}</Text><Text style={styles.detailValue}>{value}</Text></View>; }

const styles = StyleSheet.create({
  safe:{flex:1,backgroundColor:colors.bg},header:{paddingHorizontal:18,paddingTop:12,paddingBottom:16,backgroundColor:colors.card,borderBottomWidth:1,borderColor:colors.border},back:{flexDirection:"row",alignItems:"center",gap:7},backText:{fontSize:16,fontWeight:"700",color:colors.green},headerRow:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",marginTop:12},title:{fontSize:26,fontWeight:"800",color:colors.text},headerSub:{fontSize:14,color:colors.muted,marginTop:2},uploadHeader:{flexDirection:"row",alignItems:"center",gap:5,backgroundColor:colors.green,borderRadius:13,paddingHorizontal:14,paddingVertical:11},uploadHeaderText:{fontWeight:"800",color:"white",fontSize:15},content:{padding:18,paddingBottom:36},summary:{backgroundColor:colors.pale,borderRadius:18,padding:15,flexDirection:"row",alignItems:"center",gap:12,marginBottom:12},summaryIcon:{width:48,height:48,borderRadius:14,backgroundColor:"white",alignItems:"center",justifyContent:"center"},quickLinks:{flexDirection:"row",gap:9,marginBottom:17},quickLink:{flex:1,minHeight:44,paddingHorizontal:10,borderRadius:12,borderWidth:1,borderColor:colors.border,backgroundColor:colors.card,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:6},quickLinkText:{fontSize:12,fontWeight:"700",color:colors.green},flex:{flex:1},summaryLabel:{fontSize:11,fontWeight:"800",letterSpacing:1,color:colors.green},summaryCount:{fontSize:24,fontWeight:"900",color:colors.text,marginTop:1},summaryCaption:{fontSize:11,color:colors.muted},heading:{fontSize:23,fontWeight:"800",color:colors.text},sub:{color:colors.muted,fontSize:14,marginTop:4,lineHeight:20},search:{marginTop:14,borderWidth:1,borderColor:colors.border,backgroundColor:colors.card,borderRadius:14,paddingHorizontal:14,paddingVertical:12,fontSize:16,color:colors.text},filters:{gap:8,paddingVertical:12},chip:{borderWidth:1,borderColor:colors.border,borderRadius:20,paddingHorizontal:13,paddingVertical:8,backgroundColor:colors.card},chipOn:{backgroundColor:colors.green,borderColor:colors.green},chipText:{color:colors.text,fontWeight:"600",fontSize:13},chipTextOn:{color:"white"},sectionHead:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",marginTop:4,marginBottom:2},sectionTitle:{fontSize:18,fontWeight:"800",color:colors.text},count:{color:colors.green,fontWeight:"800",backgroundColor:colors.pale,paddingHorizontal:10,paddingVertical:4,borderRadius:12},notice:{padding:18,backgroundColor:colors.card,borderRadius:16,borderWidth:1,borderColor:colors.border,marginTop:12,alignItems:"center",gap:6},error:{color:colors.red,fontSize:15,textAlign:"center"},retry:{color:colors.green,fontWeight:"800",marginTop:6},card:{backgroundColor:colors.card,borderRadius:17,padding:15,borderWidth:1,borderColor:colors.border,marginTop:11},cardTop:{flexDirection:"row",alignItems:"center",gap:11},fileIcon:{width:46,height:46,borderRadius:14,backgroundColor:colors.pale,alignItems:"center",justifyContent:"center"},cardTitle:{fontSize:17,fontWeight:"800",color:colors.text},meta:{fontSize:12,color:colors.muted,marginTop:4},cardFooter:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",marginTop:13,paddingTop:10,borderTopWidth:1,borderColor:"#EEF0EA"},dateLabel:{fontSize:11,color:colors.muted,flex:1},mime:{fontSize:10,fontWeight:"800",color:colors.green,backgroundColor:colors.pale,paddingHorizontal:8,paddingVertical:4,borderRadius:7,marginLeft:7},actions:{flexDirection:"row",gap:8,marginTop:11},action:{paddingVertical:9,paddingHorizontal:13,borderRadius:11,backgroundColor:colors.pale},secondaryAction:{backgroundColor:"#F4F3EE"},actionText:{color:colors.green,fontWeight:"700",fontSize:13},modalSafe:{flex:1,backgroundColor:colors.bg},modalHeader:{height:58,backgroundColor:colors.card,borderBottomWidth:1,borderColor:colors.border,paddingHorizontal:16,flexDirection:"row",alignItems:"center",justifyContent:"space-between"},modalTitle:{fontSize:17,fontWeight:"800",color:colors.text},cancelText:{fontSize:15,color:colors.green,fontWeight:"700",minWidth:40},formContent:{padding:18,paddingBottom:40},formIntro:{fontSize:15,color:colors.muted,lineHeight:21,marginBottom:15},fileBox:{padding:13,backgroundColor:colors.card,borderWidth:1,borderColor:colors.border,borderRadius:15,flexDirection:"row",alignItems:"center",gap:10,marginBottom:17},label:{fontSize:13,fontWeight:"700",color:colors.text,marginBottom:5},fileButton:{backgroundColor:colors.pale,paddingHorizontal:12,paddingVertical:9,borderRadius:10},fileButtonText:{color:colors.green,fontWeight:"800"},removeFile:{marginLeft:-6},field:{marginBottom:13},input:{borderWidth:1,borderColor:colors.border,borderRadius:12,backgroundColor:colors.card,paddingHorizontal:13,paddingVertical:12,fontSize:16,color:colors.text,minHeight:48},multiline:{minHeight:90,paddingTop:12},categoryRow:{gap:7,paddingVertical:3},primaryButton:{minHeight:50,borderRadius:13,backgroundColor:colors.green,alignItems:"center",justifyContent:"center",flexDirection:"row",gap:8,marginTop:12,paddingHorizontal:15},primaryText:{fontSize:15,fontWeight:"800",color:"white"},disabled:{opacity:0.65},securityNote:{fontSize:12,color:colors.muted,textAlign:"center",marginTop:12,lineHeight:18},detailHero:{alignItems:"center",paddingVertical:17,marginBottom:9},detailTitle:{fontSize:21,fontWeight:"800",color:colors.text,textAlign:"center",marginTop:12},detailRow:{paddingVertical:12,borderBottomWidth:1,borderColor:colors.border},detailLabel:{fontSize:12,color:colors.muted,fontWeight:"700"},detailValue:{fontSize:16,color:colors.text,marginTop:4,lineHeight:21},archiveButton:{minHeight:48,borderRadius:12,borderWidth:1,borderColor:"#E6C6C1",alignItems:"center",justifyContent:"center",flexDirection:"row",gap:8,marginTop:10},archiveText:{color:colors.red,fontWeight:"700"},previewSafe:{flex:1,backgroundColor:colors.bg},previewImage:{flex:1,width:"100%"},
});
