import { apiFetch } from '../../services/offlineApi';
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";

import QuickAssist from "../../components/QuickAssist";
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from "../../utils/imagePickerCompat";


import { useAudioRecorderWithStates } from "react-native-nitro-sound";
import { PermissionsAndroid } from "react-native";

import { getAuthenticatedUserId, getToken } from "../../services/authStorage";
import { API_BASE_URL } from "../../constants/api";
import {
  getLocalMemories,
  createMemoryLocally,
  deleteMemoryLocally,
  upsertServerMemories,
} from "../../database/repositories/memoryRepository";
import { syncManager } from "../../services/syncManager";
import { readApiJson } from "../../services/apiResponse";
import { generateLocalId } from "../../utils/idGenerator";
import PatientBottomNav, { PATIENT_BOTTOM_CONTENT_CLEARANCE } from "../../components/PatientBottomNav";
import { useForegroundRefresh } from "../../hooks/useForegroundRefresh";

type MemoryType = "text" | "photo" | "voice";
type SelectedImage = {
  uri: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
};

function resolveImageMimeType(type?: string, fileName?: string, uri?: string): SelectedImage["mimeType"] | null {
  const declaredType = type?.split(";")[0].trim().toLowerCase();
  if (declaredType) {
    return declaredType === "image/jpeg" || declaredType === "image/png" || declaredType === "image/webp"
      ? declaredType
      : null;
  }

  const source = `${fileName ?? ""} ${uri ?? ""}`.toLowerCase();
  const extension = source.match(/\.(jpe?g|png|webp)(?:$|[?#\s])/i)?.[1]?.toLowerCase();
  if (extension === "png") return "image/png";
  if (extension === "webp") return "image/webp";
  if (extension === "jpg" || extension === "jpeg") return "image/jpeg";

  return "image/jpeg";
}

type Memory = {
  id: string;
  title: string;
  description?: string | null;
  category?: string | null;
  imageUrl?: string | null;
  audioUrl?: string | null;
  type?: MemoryType;
  createdByRole?: "PATIENT" | "CAREGIVER" | null;
  createdAt: string;
};

type Props = {
  userId?: string;
  forCaregiver?: boolean;
  onBack?: () => void;
  onHome: () => void;
  onGames: () => void;
  onSchedule: () => void;
  onMemory: () => void;
  onProfile: () => void;
  onVoiceAssistant?: () => void;
};

const COLORS = {
  background: "#FBF9F1",
  surface: "#FFFFFF",
  surfaceLow: "#F1F0E7",
  surfaceHigh: "#E3E2D9",
  primary: "#3F6F45",
  primaryContainer: "#315A36",
  onPrimary: "#FFFFFF",
  primaryFixed: "#B9D2B3",
  secondary: "#8A6040",
  secondaryContainer: "#E9D7C5",
  tertiary: "#A65D43",
  onSurface: "#1B1C17",
  onSurfaceVariant: "#565A52",
  outline: "#72766D",
  outlineVariant: "#CDD2C8",
  error: "#9B3F32",
  errorContainer: "#E7C9B9",
  onErrorContainer: "#7F2F27",
};

export default function MemoryScreen({
  userId,
  forCaregiver = false,
  onBack,
  onHome,
  onGames,
  onSchedule,
  onMemory,
  onProfile,
  onVoiceAssistant,
}: Props) {
  const { width } = useWindowDimensions();
  const isMobile = width < 768;

  const [memories, setMemories] = useState<Memory[]>([]);
  const [unavailableImageIds, setUnavailableImageIds] = useState<Set<string>>(new Set());
  const imageRefreshAttempts = useRef(new Set<string>());
  const imageRefreshInProgress = useRef(new Set<string>());
  const [caregiverPatients, setCaregiverPatients] = useState<Array<{ id: string; fullName: string }>>([]);
  const [selectedPatientId, setSelectedPatientId] = useState("");
  const [editingMemoryId, setEditingMemoryId] = useState("");
  const [loading, setLoading] = useState(true);

  const [memoryType, setMemoryType] =
    useState<MemoryType>("text");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");

  const [selectedImage, setSelectedImage] =
    useState<SelectedImage | null>(null);

  const [recordedAudio, setRecordedAudio] =
    useState<string | null>(null);
  const [mediaUploadId, setMediaUploadId] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const saveInProgress = useRef(false);

  const recorder = useAudioRecorderWithStates({ subscriptionDuration: 0.5 });

  const recorderState = recorder.state;

  const recording = recorderState.isRecording;

  const loadMemories = useCallback(async (showLoading = true) => {
    try {
      if (showLoading) setLoading(true);
      if (forCaregiver) {
        const token = await getToken();
        if (!token) throw new Error("Please log in again.");
        const patientsResponse = await fetch(`${API_BASE_URL}/api/caregiver-connections/patients`, { headers: { Authorization: `Bearer ${token}` } });
        const patientsData = await patientsResponse.json().catch(() => ({}));
        if (!patientsResponse.ok) throw new Error(patientsData.message || "Unable to load connected patients.");
        const connectedPatients = (Array.isArray(patientsData.patients) ? patientsData.patients : [])
          .map((item: any) => item?.patient)
          .filter((patient: any) => patient && typeof patient.id === "string" && patient.caregiverAccess === true)
          .map((patient: any) => ({ id: patient.id as string, fullName: String(patient.fullName || "Patient") }));
        setCaregiverPatients(connectedPatients);
        const patientId = connectedPatients.some((patient: { id: string }) => patient.id === selectedPatientId)
          ? selectedPatientId
          : connectedPatients[0]?.id || "";
        if (patientId !== selectedPatientId) setSelectedPatientId(patientId);
        if (!patientId) { setMemories([]); return; }
        const response = await fetch(`${API_BASE_URL}/api/memories/patient/${encodeURIComponent(patientId)}`, { headers: { Authorization: `Bearer ${token}` } });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.message || "Unable to load patient memories.");
        setMemories(Array.isArray(data.memories) ? data.memories : []);
        return;
      }
      // Keep support for legacy local-only sessions when reading their cache,
      // but never use the placeholder as the owner of a new sync operation.
      const targetUserId = userId || await getAuthenticatedUserId() || "patient_local";

      // 1. Instant offline load from SQLite
      const local = await getLocalMemories(targetUserId);
      if (local && local.length > 0) {
        setMemories(local as any);
      }

      // 2. Fetch server updates if online
      const token = await getToken();
      if (token) {
        try {
          const response = await apiFetch(
            `${API_BASE_URL}/api/memories`,
            {
              headers: {
                Authorization: `Bearer ${token}`,
              },
            }
          );

          const data = await response.json();

          if (response.ok && Array.isArray(data.memories)) {
            await upsertServerMemories(targetUserId, data.memories);
            const refreshed = await getLocalMemories(targetUserId);
            setMemories(refreshed as any);
          }
        } catch (netErr) {
          console.log("MemoryScreen: network fetch skipped or offline", netErr);
        }
      }
    } catch (error) {
      console.error("LOAD MEMORIES ERROR:", error);
    } finally {
      if (showLoading) setLoading(false);
    }
  }, [forCaregiver, selectedPatientId, userId]);

  const refreshMemoryImageUrl = useCallback(async (memoryId: string) => {
    if (imageRefreshInProgress.current.has(memoryId)) return;
    if (imageRefreshAttempts.current.has(memoryId)) {
      setUnavailableImageIds((current) => new Set(current).add(memoryId));
      return;
    }

    imageRefreshAttempts.current.add(memoryId);
    imageRefreshInProgress.current.add(memoryId);
    try {
      const token = await getToken();
      if (!token) throw new Error("Please sign in again.");

      let refreshed: Memory | undefined;
      if (forCaregiver) {
        if (!selectedPatientId) throw new Error("Select a connected patient first.");
        const response = await apiFetch(`${API_BASE_URL}/api/memories/patient/${encodeURIComponent(selectedPatientId)}`, {
          headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
        });
        const result = await readApiJson<{ memories?: Memory[] }>(response, "Unable to refresh this memory image.");
        refreshed = result.memories?.find((memory) => memory.id === memoryId);
      } else {
        const response = await apiFetch(`${API_BASE_URL}/api/memories/${encodeURIComponent(memoryId)}`, {
          headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
        });
        const result = await readApiJson<{ memory?: Memory }>(response, "Unable to refresh this memory image.");
        refreshed = result.memory;
      }

      if (!refreshed?.imageUrl) throw new Error("A fresh image link is not available.");
      setMemories((current) => current.map((memory) => memory.id === memoryId ? refreshed! : memory));
      if (!forCaregiver) {
        const ownerId = userId || await getAuthenticatedUserId();
        if (ownerId) await upsertServerMemories(ownerId, [refreshed]);
      }
      setUnavailableImageIds((current) => {
        const next = new Set(current);
        next.delete(memoryId);
        return next;
      });
    } catch {
      setUnavailableImageIds((current) => new Set(current).add(memoryId));
    } finally {
      imageRefreshInProgress.current.delete(memoryId);
    }
  }, [forCaregiver, selectedPatientId, userId]);

  const retryMemoryImage = useCallback((memoryId: string) => {
    imageRefreshAttempts.current.delete(memoryId);
    setUnavailableImageIds((current) => {
      const next = new Set(current);
      next.delete(memoryId);
      return next;
    });
    void refreshMemoryImageUrl(memoryId);
  }, [refreshMemoryImageUrl]);

  useEffect(() => {
    void loadMemories();
  }, [loadMemories]);

  useForegroundRefresh(() => loadMemories(false), 60_000);

  const resetForm = () => {
    setTitle("");
    setDescription("");
    setCategory("");
    setSelectedImage(null);
    setRecordedAudio(null);
    setMediaUploadId(null);
    setMemoryType("text");
    setEditingMemoryId("");
  };

  const selectMemoryType = (type: MemoryType) => {
    if (recording) {
      Alert.alert(
        "Recording in progress",
        "Please stop the recording first."
      );
      return;
    }

    setMemoryType(type);

    if (type !== "photo") {
      setSelectedImage(null);
    }

    if (type !== "voice") {
      setRecordedAudio(null);
    }
  };

  const saveTextMemory = async () => {
    if (!title.trim()) {
      Alert.alert(
        "Title required",
        "Please enter a title for this memory."
      );
      return;
    }

    if (!description.trim()) {
      Alert.alert(
        "Description required",
        "Please write something about this memory."
      );
      return;
    }

    try {
      setSaving(true);
      if (forCaregiver) {
        const token = await getToken();
        if (!token || !selectedPatientId) throw new Error("Select a connected patient first.");
        const editing = Boolean(editingMemoryId);
        const target = `${API_BASE_URL}/api/memories/patient/${encodeURIComponent(selectedPatientId)}${editing ? `/${encodeURIComponent(editingMemoryId)}` : ""}`;
        const response = await fetch(target, { method: editing ? "PUT" : "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ title: title.trim(), description: description.trim(), category: category.trim() || "Text" }) });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.message || "Unable to save patient memory.");
        resetForm(); await loadMemories(false);
        Alert.alert(editing ? "Memory updated" : "Memory saved", editing ? "The patient's memory was updated." : "The memory was added to the patient's gallery.");
        return;
      }
      const targetUserId = userId || await getAuthenticatedUserId();
      if (!targetUserId) throw new Error("Your patient account could not be identified. Please sign in again before saving this memory.");

      const created = await createMemoryLocally({
        userId: targetUserId,
        title: title.trim(),
        description: description.trim(),
        category: category.trim() || "Text",
        type: "text",
      });

      setMemories((prev) => [created as any, ...prev]);
      resetForm();

      syncManager.triggerSync().catch(() => {});

      Alert.alert(
        "Memory saved",
        "Your text memory has been saved successfully."
      );
    } catch (error) {
      console.error("SAVE TEXT MEMORY ERROR:", error);
      Alert.alert(
        "Unable to save",
        error instanceof Error ? error.message : "Please try again."
      );
    } finally {
      setSaving(false);
    }
  };

  const choosePhoto = async () => {
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          "Photo permission",
          "Please allow SmritiCare to access your photos."
        );
        return;
      }

      const result =
        await ImagePicker.launchImageLibraryAsync({
          quality: 0.8,
        });

      if (
        !result.canceled &&
        Boolean(result.assets?.[0]?.uri)
      ) {
        const asset = result.assets?.[0];
        if (asset?.uri) {
          const mimeType = resolveImageMimeType(asset.type, asset.fileName, asset.uri);
          if (!mimeType) {
            Alert.alert("Unsupported photo", "Choose a JPG, PNG, or WEBP image.");
            return;
          }
          if (selectedImage?.uri !== asset.uri) setMediaUploadId(null);
          setSelectedImage({ uri: asset.uri, mimeType });
        }
        setRecordedAudio(null);
      }
    } catch (error) {
      console.error("CHOOSE PHOTO ERROR:", error);

      Alert.alert(
        "Photo error",
        error instanceof Error
          ? error.message
          : "Unable to open your photo library."
      );
    }
  };

  const takePhoto = async () => {
    try {
      const permission =
        await ImagePicker.requestCameraPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          "Camera permission",
          "Please allow SmritiCare to use the camera."
        );
        return;
      }

      const result =
        await ImagePicker.launchCameraAsync({
          quality: 0.8,
        });

      if (
        !result.canceled &&
        Boolean(result.assets?.[0]?.uri)
      ) {
        const asset = result.assets?.[0];
        if (asset?.uri) {
          const mimeType = resolveImageMimeType(asset.type, asset.fileName, asset.uri);
          if (!mimeType) {
            Alert.alert("Unsupported photo", "Choose a JPG, PNG, or WEBP image.");
            return;
          }
          if (selectedImage?.uri !== asset.uri) setMediaUploadId(null);
          setSelectedImage({ uri: asset.uri, mimeType });
        }
        setRecordedAudio(null);
      }
    } catch (error) {
      console.error("CAMERA ERROR:", error);

      Alert.alert(
        "Camera error",
        error instanceof Error
          ? error.message
          : "Unable to open the camera."
      );
    }
  };

  const uploadMemoryFile = async (
    fileUri: string,
    fileName: string,
    mimeType: string,
    memoryType: "photo" | "voice",
    token: string,
    memoryId: string,
  ) => {
    const form = new FormData();
    form.append("file", {
      uri: fileUri,
      name: fileName,
      type: mimeType,
    } as any);
    form.append("title", title.trim());
    form.append("description", description.trim());
    form.append("category", category.trim() || (memoryType === "photo" ? "Photo" : "Voice"));
    form.append("type", memoryType);
    form.append("memoryId", memoryId);

    const uploadPath = forCaregiver ? `/api/memories/upload/patient/${encodeURIComponent(selectedPatientId)}` : "/api/memories/upload";
    const response = await apiFetch(`${API_BASE_URL}${uploadPath}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });

    const data: any = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || `Upload failed with status ${response.status}.`);
    }
    return data;
  };

  const savePhotoMemory = async () => {
    if (!title.trim()) {
      Alert.alert(
        "Title required",
        "Please enter a title for this memory."
      );
      return;
    }

    if (!selectedImage) {
      Alert.alert(
        "Photo required",
        "Please choose or take a photo first."
      );
      return;
    }

    try {
      setSaving(true);

      const token = await getToken();

      if (!token) {
        throw new Error("Please log in again.");
      }
      if (forCaregiver && !selectedPatientId) throw new Error("Select a connected patient first.");
      const memoryId = mediaUploadId || generateLocalId("media");
      if (!mediaUploadId) setMediaUploadId(memoryId);

      const extension = selectedImage.mimeType === "image/png"
        ? "png"
        : selectedImage.mimeType === "image/webp"
          ? "webp"
          : "jpg";
      const fileName = `memory-${Date.now()}.${extension}`;

      await uploadMemoryFile(
        selectedImage.uri,
        fileName,
        selectedImage.mimeType,
        "photo",
        token,
        memoryId,
      );

      resetForm();
      await loadMemories();

      Alert.alert(
        "Memory saved",
        "Your photo memory has been saved successfully."
      );
    } catch (error) {
      console.error("PHOTO UPLOAD ERROR:", error);

      Alert.alert(
        "Unable to save photo",
        error instanceof Error
          ? error.message
          : "Please try again."
      );
    } finally {
      setSaving(false);
    }
  };

  const startRecording = async () => {
    try {
      if (Platform.OS === "android") {
        const permission = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.RECORD_AUDIO
        );
        if (permission !== PermissionsAndroid.RESULTS.GRANTED) {
          Alert.alert("Microphone permission", "Please allow SmritiCare to use the microphone.");
          return;
        }
      }

      await recorder.startRecorder();

      setMediaUploadId(null);
      setSelectedImage(null);
      setRecordedAudio(null);
    } catch (error) {
      console.error(
        "START RECORDING ERROR:",
        error
      );

      Alert.alert(
        "Recording error",
        error instanceof Error
          ? error.message
          : "Unable to start recording."
      );
    }
  };

  const stopRecording = async () => {
    try {
      const uri = await recorder.stopRecorder();

      if (uri) {
        setRecordedAudio(uri);
      }
    } catch (error) {
      console.error(
        "STOP RECORDING ERROR:",
        error
      );

      Alert.alert(
        "Recording error",
        error instanceof Error
          ? error.message
          : "Unable to stop recording."
      );
    }
  };

  const saveVoiceMemory = async () => {
    if (!title.trim()) {
      Alert.alert(
        "Title required",
        "Please enter a title for this memory."
      );
      return;
    }

    if (!recordedAudio) {
      Alert.alert(
        "Recording required",
        "Please record your memory first."
      );
      return;
    }

    try {
      setSaving(true);

      const token = await getToken();

      if (!token) {
        throw new Error("Please log in again.");
      }
      if (forCaregiver && !selectedPatientId) throw new Error("Select a connected patient first.");
      const memoryId = mediaUploadId || generateLocalId("media");
      if (!mediaUploadId) setMediaUploadId(memoryId);

      const fileName = `memory-${Date.now()}.m4a`;

      await uploadMemoryFile(
        recordedAudio,
        fileName,
        "audio/mp4",
        "voice",
        token,
        memoryId,
      );

      resetForm();
      await loadMemories();

      Alert.alert(
        "Memory saved",
        "Your voice memory has been saved successfully."
      );
    } catch (error) {
      console.error("VOICE UPLOAD ERROR:", error);

      Alert.alert(
        "Unable to save",
        error instanceof Error
          ? error.message
          : "Please try again."
      );
    } finally {
      setSaving(false);
    }
  };

  const saveMemory = async () => {
    if (saveInProgress.current) return;
    saveInProgress.current = true;
    try {
      if (memoryType === "text") {
        await saveTextMemory();
      } else if (memoryType === "photo") {
        await savePhotoMemory();
      } else {
        await saveVoiceMemory();
      }
    } finally {
      saveInProgress.current = false;
    }
  };

  const deleteMemory = async (id: string) => {
    const performDelete = async () => {
      try {
        if (forCaregiver) {
          const token = await getToken();
          if (!token || !selectedPatientId) throw new Error("Select a connected patient first.");
          const response = await fetch(`${API_BASE_URL}/api/memories/patient/${encodeURIComponent(selectedPatientId)}/${encodeURIComponent(id)}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
          const data = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(data.message || "Unable to delete patient memory.");
          setMemories((current) => current.filter((memory) => memory.id !== id));
          Alert.alert("Memory deleted", "The memory was removed from the patient's gallery.");
          return;
        }
        const targetUserId = userId || await getAuthenticatedUserId();
        if (!targetUserId) throw new Error("Your patient account could not be identified. Please sign in again before deleting this memory.");
        await deleteMemoryLocally(targetUserId, id);

        setMemories((current) =>
          current.filter(
            (memory) => memory.id !== id
          )
        );

        syncManager.triggerSync().catch(() => {});
      } catch (error) {
        Alert.alert(
          "Delete failed",
          error instanceof Error
            ? error.message
            : "Please try again."
        );
      }
    };

    if (Platform.OS === "web") {
      const confirmed = window.confirm(
        "Are you sure you want to delete this memory?"
      );

      if (confirmed) {
        await performDelete();
      }

      return;
    }

    Alert.alert(
      "Delete memory?",
      "This memory will be removed permanently.",
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Delete",
          style: "destructive",
          onPress: performDelete,
        },
      ]
    );
  };

  const openAudio = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert(
        "Unable to play",
        "The voice recording could not be opened."
      );
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.screen}>
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={[
            styles.content,
            isMobile && styles.contentMobile,
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.header}>
            {onBack && (
              <Pressable
                style={styles.backButton}
                onPress={onBack}
              >
                <MaterialIcons
                  name="arrow-back"
                  size={25}
                  color={COLORS.primary}
                />
                <Text style={styles.backText}>
                  Back
                </Text>
              </Pressable>
            )}

            <Text style={styles.title}>
              {forCaregiver ? "Patient Memories" : "My Memories"}
            </Text>

            <Text style={styles.subtitle}>
              {forCaregiver ? "Share a photo, story or voice memory with your patient." : "Save important people, places, moments and stories."}
            </Text>
          </View>

          {forCaregiver ? (
            caregiverPatients.length ? (
              <View style={styles.card}>
                <Text style={styles.typeLabel}>Select connected patient</Text>
                <View style={[styles.typeRow, isMobile && styles.typeRowMobile]}>
                  {caregiverPatients.map((patient) => (
                    <TypeButton key={patient.id} icon="person" label={patient.fullName} active={selectedPatientId === patient.id} onPress={() => setSelectedPatientId(patient.id)} />
                  ))}
                </View>
                <Text style={styles.date}>New memories are saved to the selected patient's account.</Text>
              </View>
            ) : (
              <View style={styles.card}><Text style={styles.emptyText}>No connected patient with caregiver access is available.</Text></View>
            )
          ) : null}

          {(!forCaregiver || Boolean(selectedPatientId)) ? <View style={styles.card}>
            <Text style={styles.cardTitle}>
              {editingMemoryId ? "Edit patient memory" : "Add a memory"}
            </Text>

            <Text style={styles.typeLabel}>
              How would you like to save it?
            </Text>

            <View
              style={[
                styles.typeRow,
                isMobile && styles.typeRowMobile,
              ]}
            >
              <TypeButton
                icon="description"
                label="Text"
                active={memoryType === "text"}
                onPress={() =>
                  selectMemoryType("text")
                }
              />

              <TypeButton
                icon="photo-camera"
                label="Photo"
                active={memoryType === "photo"}
                onPress={() =>
                  selectMemoryType("photo")
                }
              />

              <TypeButton
                icon="mic"
                label="Voice"
                active={memoryType === "voice"}
                onPress={() =>
                  selectMemoryType("voice")
                }
              />
            </View>

            <TextInput
              style={styles.input}
                      accessibilityLabel="Memory title"
              placeholder="Memory title"
              placeholderTextColor={COLORS.outline}
              value={title}
              onChangeText={setTitle}
            />

            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder={
                memoryType === "voice"
                  ? "Add a description or note about this recording"
                  : "Tell us about this memory"
              }
              placeholderTextColor={COLORS.outline}
              value={description}
              onChangeText={setDescription}
              multiline
            />

            <TextInput
              style={styles.input}
              placeholder="Category (optional)"
              placeholderTextColor={COLORS.outline}
              value={category}
              onChangeText={setCategory}
            />

            {memoryType === "text" && (
              <Pressable
                style={[
                  styles.saveButton,
                  saving &&
                    styles.saveButtonDisabled,
                ]}
                onPress={saveMemory}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator
                    color={COLORS.onPrimary}
                  />
                ) : (
                  <Text
                    style={styles.saveButtonText}
                  >
                    Save Memory
                  </Text>
                )}
              </Pressable>
            )}

            {memoryType === "photo" && (
              <>
                <View
                  style={[
                    styles.actionRow,
                    isMobile &&
                      styles.actionRowMobile,
                  ]}
                >
                  <Pressable
                    style={styles.actionButton}
                    onPress={choosePhoto}
                    disabled={saving}
                  >
                    <MaterialIcons
                      name="photo-library"
                      size={27}
                      color={COLORS.primary}
                    />
                    <Text style={styles.actionText}>
                      Gallery
                    </Text>
                  </Pressable>

                  <Pressable
                    style={styles.actionButton}
                    onPress={takePhoto}
                    disabled={saving}
                  >
                    <MaterialIcons
                      name="photo-camera"
                      size={27}
                      color={COLORS.primary}
                    />
                    <Text style={styles.actionText}>
                      Camera
                    </Text>
                  </Pressable>
                </View>

                {selectedImage && (
                  <View
                    style={styles.previewContainer}
                  >
                    <Image
                      source={{
                        uri: selectedImage.uri,
                      }}
                      style={styles.previewImage}
                      resizeMode="cover"
                    />

                    <Text style={styles.previewText}>
                      Photo selected
                    </Text>
                  </View>
                )}

                <Pressable
                  style={[
                    styles.saveButton,
                    (!selectedImage || saving) &&
                      styles.saveButtonDisabled,
                  ]}
                  onPress={saveMemory}
                  disabled={!selectedImage || saving}
                >
                  {saving ? (
                    <ActivityIndicator
                      color={COLORS.onPrimary}
                    />
                  ) : (
                    <Text
                      style={styles.saveButtonText}
                    >
                      Save Photo Memory
                    </Text>
                  )}
                </Pressable>
              </>
            )}

            {memoryType === "voice" && (
              <>
                <Pressable
                  style={[
                    styles.voiceButton,
                    recording &&
                      styles.voiceButtonRecording,
                  ]}
                  onPress={
                    recording
                      ? stopRecording
                      : startRecording
                  }
                  disabled={saving}
                >
                  <MaterialIcons
                    name={
                      recording
                        ? "stop"
                        : "mic"
                    }
                    size={28}
                    color={
                      recording
                        ? COLORS.error
                        : COLORS.primary
                    }
                  />

                  <Text
                    style={styles.voiceButtonText}
                  >
                    {recording
                      ? "Stop Recording"
                      : "Start Recording"}
                  </Text>
                </Pressable>

                {recording && (
                  <View
                    style={styles.recordingStatus}
                  >
                    <View
                      style={styles.recordingDot}
                    />

                    <Text
                      style={styles.recordingText}
                    >
                      Recording...
                    </Text>

                    <Text
                      style={styles.recordingTime}
                    >
                      {Math.round(
                        recorderState.currentPosition /
                          1000
                      )}
                      s
                    </Text>
                  </View>
                )}

                {recordedAudio && !recording && (
                  <View
                    style={styles.voicePreview}
                  >
                    <View style={styles.voiceTitleRow}>
                      <MaterialIcons name="mic" size={22} color={COLORS.primary} />
                      <Text style={styles.voiceTitle}>Recording ready</Text>
                    </View>

                    <Text
                      style={styles.voiceDuration}
                    >
                      {Math.round(
                        recorderState.currentPosition /
                          1000
                      )}{" "}
                      seconds
                    </Text>

                    <Pressable
                      style={styles.saveButton}
                      onPress={saveMemory}
                      disabled={saving}
                    >
                      {saving ? (
                        <ActivityIndicator
                          color={COLORS.onPrimary}
                        />
                      ) : (
                        <Text
                          style={
                            styles.saveButtonText
                          }
                        >
                          Save Voice Memory
                        </Text>
                      )}
                    </Pressable>
                  </View>
                )}
              </>
            )}
          </View> : null}

          <View style={styles.sectionHeader}>
            <View>
              <Text style={styles.sectionTitle}>
                Saved memories
              </Text>

              <Text style={styles.sectionSubtitle}>
                {memories.length}{" "}
                {memories.length === 1
                  ? "memory"
                  : "memories"}
              </Text>
            </View>

            <Pressable onPress={() => void loadMemories()}>
              <View style={styles.refreshButton}>
                <MaterialIcons
                  name="refresh"
                  size={18}
                  color={COLORS.primary}
                />

                <Text style={styles.refreshText}>
                  Refresh
                </Text>
              </View>
            </Pressable>
          </View>

          {loading ? (
            <ActivityIndicator
              size="large"
              color={COLORS.primary}
              style={styles.loader}
            />
          ) : memories.length === 0 ? (
            <View style={styles.emptyCard}>
              <View style={styles.emptyIconCircle}>
                <MaterialIcons
                  name="auto-stories"
                  size={31}
                  color={COLORS.primary}
                />
              </View>

              <Text style={styles.emptyTitle}>
                No memories yet
              </Text>

              <Text style={styles.emptyText}>
                {forCaregiver ? "Add a text, photo or voice memory for your patient." : "Add your first memory using text, a photo or a voice recording."}
              </Text>
            </View>
          ) : (
            memories.map((memory) => (
              <View
                key={memory.id}
                style={styles.memoryCard}
              >
                {memory.imageUrl ? unavailableImageIds.has(memory.id) ? (
                  <View style={styles.memoryImageError} accessibilityRole="alert">
                    <MaterialIcons name="image-not-supported" size={28} color={COLORS.onSurfaceVariant} />
                    <Text style={styles.memoryImageErrorText}>This private image could not be loaded.</Text>
                    <Pressable onPress={() => retryMemoryImage(memory.id)} accessibilityRole="button" style={styles.memoryImageRetry}>
                      <Text style={styles.memoryImageRetryText}>Try again</Text>
                    </Pressable>
                  </View>
                ) : (
                  <Image
                    source={{ uri: memory.imageUrl }}
                    style={styles.memoryImage}
                    resizeMode="cover"
                    onError={() => void refreshMemoryImageUrl(memory.id)}
                    onLoad={() => {
                      imageRefreshAttempts.current.delete(memory.id);
                      setUnavailableImageIds((current) => {
                        if (!current.has(memory.id)) return current;
                        const next = new Set(current);
                        next.delete(memory.id);
                        return next;
                      });
                    }}
                  />
                ) : null}

                <View style={styles.memoryBody}>
                  <View style={styles.memoryHeader}>
                    <View
                      style={styles.memoryTitleRow}
                    >
                      <View
                        style={
                          styles.memoryTypeIcon
                        }
                      >
                        <MaterialIcons
                          name={
                            memory.type === "photo"
                              ? "photo"
                              : memory.type ===
                                "voice"
                              ? "mic"
                              : "description"
                          }
                          size={19}
                          color={COLORS.primary}
                        />
                      </View>

                      <Text
                        style={styles.memoryTitle}
                      >
                        {memory.title}
                      </Text>
                    </View>

                    {forCaregiver ? (
                      <Pressable onPress={() => { setEditingMemoryId(memory.id); setTitle(memory.title); setDescription(memory.description || ""); setCategory(memory.category || ""); setMemoryType("text"); }} style={styles.deleteButton} accessibilityLabel="Edit patient memory">
                        <MaterialIcons name="edit" size={19} color={COLORS.primary} />
                      </Pressable>
                    ) : null}
                    <Pressable onPress={() => deleteMemory(memory.id)} style={styles.deleteButton} accessibilityLabel="Delete memory">
                      <MaterialIcons name="delete-outline" size={19} color={COLORS.error} />
                    </Pressable>
                  </View>

                  {memory.category && (
                    <View style={styles.categoryBadge}>
                      <Text style={styles.category}>
                        {memory.category}
                      </Text>
                    </View>
                  )}

                  {memory.description && (
                    <Text style={styles.description}>
                      {memory.description}
                    </Text>
                  )}

                  {memory.createdByRole === "CAREGIVER" ? <Text style={styles.date}>Added by your caregiver</Text> : null}

                  {memory.type === "voice" &&
                    memory.audioUrl && (
                      <Pressable
                        style={styles.playButton}
                        onPress={() =>
                          openAudio(
                            memory.audioUrl!
                          )
                        }
                      >
                        <MaterialIcons
                          name="play-arrow"
                          size={20}
                          color={COLORS.primary}
                        />

                        <Text
                          style={styles.playText}
                        >
                          Play voice memory
                        </Text>
                      </Pressable>
                    )}

                  <Text style={styles.date}>
                    {new Date(
                      memory.createdAt
                    ).toLocaleDateString(undefined, {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })}
                  </Text>
                </View>
              </View>
            ))
          )}

          <View style={styles.bottomSpace} />
        </ScrollView>

        {!forCaregiver ? <PatientBottomNav
          activeTab="memory"
          onHome={onHome}
          onGames={onGames}
          onSchedule={onSchedule}
          onMemory={onMemory}
          onProfile={onProfile}
        /> : null}

        {!forCaregiver ? <QuickAssist
          bottomOffset={84}
          onVoiceAssistant={onVoiceAssistant}
        /> : null}
      </View>
    </SafeAreaView>
  );
}

function TypeButton({
  icon,
  label,
  active,
  onPress,
}: {
  icon: React.ComponentProps<typeof MaterialIcons>["name"];
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={[
        styles.typeButton,
        active && styles.typeButtonActive,
      ]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label} memory type`}
      accessibilityState={{ selected: active }}
    >
      <MaterialIcons
        name={icon}
        size={24}
        color={active ? COLORS.primary : COLORS.onSurfaceVariant}
      />

      <Text
        style={[
          styles.typeButtonText,
          active &&
            styles.typeButtonTextActive,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  scrollView: {
    flex: 1,
  },

  content: {
    width: "100%",
    maxWidth: 1100,
    alignSelf: "center",
    paddingHorizontal: 28,
    paddingTop: 24,
  },

  contentMobile: {
    paddingHorizontal: 16,
    paddingTop: 18,
  },

  header: {
    marginBottom: 20,
  },

  backButton: {
    alignSelf: "flex-start",
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginBottom: 7,
  },

  backText: {
    color: COLORS.primary,
    fontSize: 15,
    fontWeight: "800",
  },

  title: {
    fontSize: 30,
    lineHeight: 38,
    fontWeight: "800",
    color: COLORS.primary,
  },

  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    color: COLORS.onSurfaceVariant,
    marginTop: 5,
  },

  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    padding: 18,
    marginBottom: 25,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
  },

  cardTitle: {
    fontSize: 21,
    fontWeight: "800",
    color: COLORS.onSurface,
    marginBottom: 14,
  },

  typeLabel: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.onSurfaceVariant,
    marginBottom: 9,
  },

  typeRow: {
    flexDirection: "row",
    gap: 9,
    marginBottom: 16,
  },

  typeRowMobile: {
    flexDirection: "row",
  },

  typeButton: {
    flex: 1,
    minHeight: 68,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
    backgroundColor: COLORS.surfaceLow,
    alignItems: "center",
    justifyContent: "center",
  },

  typeButtonActive: {
    backgroundColor: COLORS.primaryFixed,
    borderColor: COLORS.primary,
  },

  typeButtonText: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.onSurfaceVariant,
  },

  typeButtonTextActive: {
    color: COLORS.primary,
    fontWeight: "900",
  },

  input: {
    minHeight: 52,
    backgroundColor: COLORS.surfaceLow,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 16,
    color: COLORS.onSurface,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
  },

  textArea: {
    minHeight: 100,
    textAlignVertical: "top",
  },

  actionRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 2,
  },

  actionRowMobile: {
    flexDirection: "row",
  },

  actionButton: {
    flex: 1,
    minHeight: 72,
    backgroundColor: COLORS.primaryFixed,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    padding: 8,
    borderWidth: 1,
    borderColor: "#C5D8C1",
  },

  actionText: {
    fontSize: 14,
    fontWeight: "800",
    color: COLORS.primary,
    marginTop: 5,
  },

  previewContainer: {
    marginTop: 16,
  },

  previewImage: {
    width: "100%",
    height: 220,
    borderRadius: 15,
    backgroundColor: COLORS.surfaceHigh,
  },

  previewText: {
    fontSize: 14,
    color: COLORS.onSurfaceVariant,
    marginTop: 8,
  },

  saveButton: {
    minHeight: 52,
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 14,
  },

  saveButtonDisabled: {
    backgroundColor: COLORS.outline,
    opacity: 0.65,
  },

  saveButtonText: {
    color: COLORS.onPrimary,
    fontSize: 16,
    fontWeight: "800",
  },

  voiceButton: {
    minHeight: 76,
    backgroundColor: COLORS.primaryFixed,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#C5D8C1",
  },

  voiceButtonRecording: {
    backgroundColor: COLORS.errorContainer,
    borderColor: COLORS.error,
  },

  voiceButtonText: {
    color: COLORS.primary,
    fontSize: 15,
    fontWeight: "800",
    marginTop: 4,
  },

  recordingStatus: {
    marginTop: 14,
    backgroundColor: COLORS.errorContainer,
    borderRadius: 12,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
  },

  recordingDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.error,
    marginRight: 8,
  },

  recordingText: {
    color: COLORS.onErrorContainer,
    fontSize: 15,
    fontWeight: "700",
    flex: 1,
  },

  recordingTime: {
    color: COLORS.onErrorContainer,
    fontSize: 15,
    fontWeight: "800",
  },

  voicePreview: {
    marginTop: 14,
    backgroundColor: COLORS.surfaceLow,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
  },

  voiceTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: COLORS.primary,
  },

  voiceTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },

  voiceDuration: {
    fontSize: 14,
    color: COLORS.onSurfaceVariant,
    marginTop: 5,
  },

  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },

  sectionTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: COLORS.onSurface,
  },

  sectionSubtitle: {
    fontSize: 13,
    color: COLORS.onSurfaceVariant,
    marginTop: 3,
  },

  refreshButton: {
    minHeight: 38,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: COLORS.primaryFixed,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },

  refreshText: {
    color: COLORS.primary,
    fontSize: 13,
    fontWeight: "800",
  },

  loader: {
    marginTop: 30,
  },

  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 28,
    alignItems: "center",
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
  },

  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: COLORS.primaryFixed,
    alignItems: "center",
    justifyContent: "center",
  },

  emptyTitle: {
    fontSize: 19,
    fontWeight: "800",
    color: COLORS.onSurface,
    marginTop: 12,
    marginBottom: 6,
  },

  emptyText: {
    maxWidth: 500,
    textAlign: "center",
    fontSize: 15,
    lineHeight: 22,
    color: COLORS.onSurfaceVariant,
  },

  memoryCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    overflow: "hidden",
    marginBottom: 15,
    borderWidth: 1,
    borderColor: COLORS.outlineVariant,
  },

  memoryImage: {
    width: "100%",
    height: 220,
    backgroundColor: COLORS.surfaceHigh,
  },

  memoryImageError: {
    minHeight: 160,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 16,
    backgroundColor: COLORS.surfaceLow,
  },

  memoryImageErrorText: {
    color: COLORS.onSurfaceVariant,
    fontSize: 14,
    textAlign: "center",
  },

  memoryImageRetry: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: COLORS.primaryFixed,
  },

  memoryImageRetryText: {
    color: COLORS.primary,
    fontWeight: "700",
  },

  memoryBody: {
    padding: 16,
  },

  memoryHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 10,
  },

  memoryTitleRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },

  memoryTypeIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: COLORS.primaryFixed,
    alignItems: "center",
    justifyContent: "center",
  },

  memoryTitle: {
    flex: 1,
    fontSize: 19,
    lineHeight: 25,
    fontWeight: "800",
    color: COLORS.onSurface,
    paddingTop: 4,
  },

  deleteButton: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: COLORS.errorContainer,
    alignItems: "center",
    justifyContent: "center",
  },

  categoryBadge: {
    alignSelf: "flex-start",
    backgroundColor: COLORS.secondaryContainer,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginTop: 9,
  },

  category: {
    color: COLORS.secondary,
    fontSize: 12,
    fontWeight: "800",
  },

  description: {
    color: COLORS.onSurfaceVariant,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 9,
  },

  playButton: {
    alignSelf: "flex-start",
    backgroundColor: COLORS.primaryFixed,
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 14,
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },

  playText: {
    color: COLORS.primary,
    fontWeight: "800",
  },

  date: {
    color: COLORS.onSurfaceVariant,
    fontSize: 12,
    marginTop: 12,
  },

  bottomSpace: {
    height: PATIENT_BOTTOM_CONTENT_CLEARANCE,
  },

  bottomNav: {
    height: 76,
    width: "100%",
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.outlineVariant,
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    paddingHorizontal: 5,
  },

  navButton: {
    flex: 1,
    minHeight: 60,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },

  navButtonActive: {
    backgroundColor: COLORS.primaryFixed,
  },

  navLabel: {
    fontSize: 11,
    color: COLORS.onSurfaceVariant,
    fontWeight: "600",
    marginTop: 3,
  },

  navLabelActive: {
    color: COLORS.primary,
    fontWeight: "800",
  },

});



