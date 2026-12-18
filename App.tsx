import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

// ============================================================
// WELCOME
// ============================================================

import WelcomeScreen from "./src/screens/WelcomeScreen";

// ============================================================
// PATIENT SCREENS
// ============================================================

import HomeScreen from "./src/screens/home/HomeScreen";
import LoginScreen from "./src/screens/auth/LoginScreen";
import SignupScreen from "./src/screens/auth/SignupScreen";
import ProfileScreen from "./src/screens/profile/ProfileScreen";
import OfflineScreen from "./src/screens/OfflineScreen";
import ScheduleScreen from "./src/screens/reminders/ScheduleScreen";
import MemoryScreen from "./src/screens/memories/MemoryScreen";
import GamesScreen from "./src/screens/games/GamesScreen";
import GuessFoodScreen from "./src/screens/games/GuessFoodScreen";
import TraditionalDressScreen from "./src/screens/games/TraditionalDressScreen";
import FestivalMemoryScreen from "./src/screens/games/FestivalMemoryScreen";
import BelongsTogetherScreen from "./src/screens/games/BelongsTogetherScreen";
import SpotDifferenceScreen from "./src/screens/games/SpotDifferenceScreen";
import OddOneOutScreen from "./src/screens/games/OddOneOutScreen";
import ColorSequenceScreen from "./src/screens/games/ColorSequenceScreen";
import SoundGamesScreen from "./src/screens/games/SoundGamesScreen";
import WhatIsMissingScreen from "./src/screens/games/WhatIsMissingScreen";
import MemoryMatchScreen from "./src/screens/games/MemoryMatchScreen";

// ============================================================
// PATIENT FEATURE SCREENS
// ============================================================

import MedicalHelpScreen from "./src/screens/medical/MedicalHelpScreen";
import MedicalAccessScreen from "./src/screens/medical/MedicalAccessScreen";
import DoctorAppointmentsScreen from "./src/screens/medical/DoctorAppointmentsScreen";
import CognitiveScoreScreen from "./src/screens/home/CognitiveScoreScreen";
import CallFamilyScreen from "./src/screens/home/CallFamilyScreen";
import VoiceAssistantScreen from "./src/screens/home/VoiceAssistantScreen";

// ============================================================
// CAREGIVER AUTHENTICATION
// ============================================================

import CaregiverAuthScreen from "./src/screens/auth/CaregiverAuthScreen";
import CaregiverLoginScreen from "./src/screens/caregiver/CaregiverLoginScreen";
import CaregiverSignupScreen from "./src/screens/caregiver/CaregiverSignupScreen";

// ============================================================
// CAREGIVER APPLICATION
// ============================================================

import CaregiverDashboardScreen from "./src/screens/caregiver/CaregiverDashboardScreen";
import CaregiverProfileScreen from "./src/screens/caregiver/CaregiverProfileScreen";
import CaregiverAlertsScreen from "./src/screens/caregiver/CaregiverAlertsScreen";
import CaregiverRemindersScreen from "./src/screens/caregiver/CaregiverRemindersScreen";
import CognitiveProgressScreen from "./src/screens/caregiver/CognitiveProgressScreen";
import CaregiverNotesScreen from "./src/screens/caregiver/CaregiverNotesScreen";
import CaregiverMedicalHelpScreen from "./src/screens/medical/CaregiverMedicalHelpScreen";

// ============================================================
// SERVICES
// ============================================================

import { getCurrentPatient } from "./src/services/api";
import { getCurrentCaregiver } from "./src/services/auth";

import {
  clearAuthSession,
  getAuthenticatedUserId,
  getAuthRole,
  getToken,
  saveAuthSession,
} from "./src/services/authStorage";

import { initDatabase } from "./src/database/sqlite";

import { syncManager } from "./src/services/syncManager";
import { networkMonitor } from "./src/services/networkMonitor";

import {
  getLocalProfile,
  saveServerProfile,
} from "./src/database/repositories/profileRepository";

// ============================================================
// PATIENT USER TYPE
// ============================================================

type PatientUser = {
  id: string;
  fullName: string;
  email: string;
  role: string;

  age?: number | null;
  phone?: string | null;
  dateOfBirth?: string | null;
  gender?: string | null;
  address?: string | null;
  city?: string | null;
  bloodGroup?: string | null;
  medicalNotes?: string | null;
  profileImageUrl?: string | null;

  language?: string | null;

  caregiverName?: string | null;
  caregiverAccess?: boolean;

  gpsSharing?: boolean;

  textSize?: string | null;

  createdAt?: string | Date;
  updatedAt?: string | Date;
};

// ============================================================
// SCREEN TYPE
// ============================================================

type Screen =
  // ----------------------------------------------------------
  // Common
  // ----------------------------------------------------------

  | "welcome"

  // ----------------------------------------------------------
  // Patient authentication
  // ----------------------------------------------------------

  | "login"
  | "signup"

  // ----------------------------------------------------------
  // Patient application
  // ----------------------------------------------------------

  | "home"
  | "games"
  | "schedule"
  | "memory"
  | "profile"
  | "offline"

  // ----------------------------------------------------------
  // Patient feature screens
  // ----------------------------------------------------------

  | "medical-help"
  | "medical-access"
  | "medical-appointments"
  | "call-family"
  | "cognitive-score"
  | "voice-assistant"

  // ----------------------------------------------------------
  // Caregiver authentication
  // ----------------------------------------------------------

  | "caregiver-auth"
  | "caregiver-login"
  | "caregiver-signup"

  // ----------------------------------------------------------
  // Caregiver application
  // ----------------------------------------------------------

  | "caregiver-dashboard"
  | "caregiver-profile"
  | "caregiver-alerts"
  | "caregiver-reminders"
  | "caregiver-cognitive-progress"
  | "caregiver-notes"
  | "caregiver-memory"
  | "caregiver-medical-help"

  // ----------------------------------------------------------
  // Game screens
  // ----------------------------------------------------------

  | "guess-food"
  | "traditional-dress"
  | "festival-memory"
  | "belongs-together"
  | "spot-difference"
  | "odd-one-out"
  | "color-sequence"
  | "sound-games"
  | "what-is-missing"
  | "memory-match";

// ============================================================
// APP CONTENT
// ============================================================

function AppContent() {
  const [screen, setScreen] =
    useState<Screen>("welcome");

  const [patient, setPatient] =
    useState<PatientUser | null>(null);

  const handleProfileImageChanged = useCallback((profileImageUrl: string | null) => {
    setPatient((current) => current
      ? { ...current, profileImageUrl }
      : current);
  }, []);

  const [loading, setLoading] =
    useState(true);

  // ============================================================
  // INITIALIZE
  // ============================================================

  useEffect(() => {
    initializeApp();
    // Authentication/session restoration is intentionally a one-time mount task.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function initializeApp() {
    try {
      await initDatabase();
    } catch (error) {
      console.warn(
        "SmritiCare: SQLite initialization error:",
        error,
      );
    }

    try {
      await restoreAuthenticationSession();
    } catch (error) {
      console.warn(
        "SmritiCare: authentication restore error:",
        error,
      );

      setPatient(null);
      setScreen("welcome");
    } finally {
      setLoading(false);
    }
  }

  // ============================================================
  // RESTORE AUTHENTICATION
  // ============================================================

  async function restoreAuthenticationSession() {
    const token = await getToken();
    const role = await getAuthRole();

    if (!token) {
      setPatient(null);
      setScreen("welcome");
      return;
    }

    // ----------------------------------------------------------
    // CAREGIVER
    // ----------------------------------------------------------

    if (role === "caregiver") {
      try {
        await getCurrentCaregiver(token);
      } catch (error) {
        // A transient Render/network failure must not turn into a logout.
        const message = error instanceof Error ? error.message : "";
        if (/not a caregiver|invalid or expired|no authentication token/i.test(message)) {
          await clearAuthSession();
          setScreen("welcome");
          return;
        }
      }
      setScreen("caregiver-dashboard");
      return;
    }

    // ----------------------------------------------------------
    // PATIENT
    // ----------------------------------------------------------

    await restorePatientSession(token);
  }

  // ============================================================
  // RESTORE PATIENT SESSION
  // ============================================================

  async function restorePatientSession(
    token: string,
  ) {
    const online = await networkMonitor.refresh();

    if (online) {
      try {
        const result = await getCurrentPatient(token);
        const user = result.user as PatientUser;
        if (!result.success || !user?.id) {
          throw new Error("Unable to restore patient session.");
        }

        setPatient(user);
        await saveAuthSession(token, "patient");
        syncManager.setUserId(user.id);

        // Cache the complete profile. Previously only a few fields were
        // written here, which replaced useful offline profile data with nulls.
        try {
          await saveServerProfile({
            userId: user.id,
            fullName: user.fullName,
            email: user.email,
            role: user.role,
            age: user.age,
            phone: user.phone,
            dateOfBirth: user.dateOfBirth,
            gender: user.gender,
            address: user.address,
            city: user.city,
            bloodGroup: user.bloodGroup,
            medicalNotes: user.medicalNotes,
            profileImageUrl: user.profileImageUrl,
            language: user.language ?? undefined,
            caregiverName: user.caregiverName,
            caregiverAccess: user.caregiverAccess,
            gpsSharing: user.gpsSharing,
            textSize: user.textSize ?? undefined,
            syncStatus: "SYNCED",
          });
        } catch (cacheError) {
          console.warn("SmritiCare: unable to cache patient profile:", cacheError);
        }
        setScreen("home");
        return;
      } catch (requestError) {
        const message = requestError instanceof Error ? requestError.message : "";
        if (/status 401|status 403|invalid or expired|authentication required|not a patient/i.test(message)) {
          await clearAuthSession();
          setPatient(null);
          setScreen("welcome");
          return;
        }
        console.info("SmritiCare: profile server unavailable; trying cached session.");
      }
    }

    try {
      const cachedUserId = await getAuthenticatedUserId();
      const cached = (cachedUserId
        ? await getLocalProfile(cachedUserId)
        : null) ?? await getLocalProfile("patient_local");

      if (cached) {
        const localPatient: PatientUser = {
          id: cached.userId,
          fullName: cached.fullName,
          email: cached.email,
          role: cached.role || "PATIENT",
          age: cached.age ?? null,
          phone: cached.phone ?? null,
          dateOfBirth: cached.dateOfBirth ?? null,
          gender: cached.gender ?? null,
          address: cached.address ?? null,
          city: cached.city ?? null,
          bloodGroup: cached.bloodGroup ?? null,
          medicalNotes: cached.medicalNotes ?? null,
          profileImageUrl: cached.profileImageUrl ?? null,
          language: cached.language ?? null,
          caregiverName: cached.caregiverName ?? null,
          caregiverAccess: cached.caregiverAccess,
          gpsSharing: cached.gpsSharing,
          textSize: cached.textSize ?? null,
          createdAt: cached.updatedAt,
          updatedAt: cached.updatedAt,
        };

        setPatient(localPatient);
        await saveAuthSession(token, "patient");
        syncManager.setUserId(cached.userId);
        setScreen("home");
        return;
      }
    } catch (cacheError) {
      console.warn("SmritiCare: local patient cache restore failed:", cacheError);
    }

    await clearAuthSession();
    setPatient(null);
    setScreen("welcome");
  }

  // ============================================================
  // PATIENT LOGIN
  // ============================================================

  const activatePatientSession = async (
    token: string,
    user: PatientUser,
  ) => {
    try {
      await saveAuthSession(token, "patient");
      setPatient(user);
      syncManager.setUserId(user.id);
      try {
        await saveServerProfile({
          userId: user.id,
          fullName: user.fullName,
          email: user.email,
          role: user.role,
          age: user.age,
          phone: user.phone,
          dateOfBirth: user.dateOfBirth,
          gender: user.gender,
          address: user.address,
          city: user.city,
          bloodGroup: user.bloodGroup,
          medicalNotes: user.medicalNotes,
          profileImageUrl: user.profileImageUrl,
          language: user.language ?? undefined,
          caregiverName: user.caregiverName,
          caregiverAccess: user.caregiverAccess,
          gpsSharing: user.gpsSharing,
          textSize: user.textSize ?? undefined,
          syncStatus: "SYNCED",
        });
      } catch (cacheError) {
        console.warn("SmritiCare: unable to cache patient profile:", cacheError);
      }
      setScreen("home");
    } catch (error) {
      console.warn(
        "SmritiCare: unable to save patient login:",
        error,
      );

      setScreen("welcome");
    }
  };

  const handlePatientLogin = (token: string, user: PatientUser) =>
    activatePatientSession(token, user);

  // ============================================================
  // PATIENT SIGNUP
  // ============================================================

  const handlePatientSignup = (token: string, user: PatientUser) =>
    activatePatientSession(token, user);

  // ============================================================
  // CAREGIVER LOGIN
  // ============================================================

  const handleCaregiverLogin = async (
    token?: string,
  ) => {
    try {
      if (token) {
        await saveAuthSession(
          token,
          "caregiver",
        );
      }

      setScreen("caregiver-dashboard");
    } catch (error) {
      console.warn(
        "SmritiCare: unable to save caregiver login:",
        error,
      );

      setScreen("caregiver-login");
    }
  };

  // ============================================================
  // CAREGIVER SIGNUP
  // ============================================================

  const handleCaregiverSignup = async (
    token?: string,
  ) => {
    try {
      if (token) {
        await saveAuthSession(
          token,
          "caregiver",
        );
      }

      setScreen("caregiver-dashboard");
    } catch (error) {
      console.warn(
        "SmritiCare: unable to save caregiver signup session:",
        error,
      );

      setScreen("caregiver-signup");
    }
  };

  // ============================================================
  // LOGOUT
  // ============================================================

  const handleLogout = async () => {
    try {
      await clearAuthSession();
    } catch (error) {
      console.warn(
        "SmritiCare: unable to clear authentication:",
        error,
      );
    }

    setPatient(null);

    try {
      syncManager.setUserId("");
    } catch (error) {
      console.warn(
        "SmritiCare: unable to reset sync manager:",
        error,
      );
    }

    setScreen("welcome");
  };

  // ============================================================
  // LOADING
  // ============================================================

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator
          size="large"
          color="#3F6F45"
        />
      </View>
    );
  }

  // ============================================================
  // WELCOME
  // ============================================================

  if (screen === "welcome") {
    return (
      <WelcomeScreen
        onPatient={() => {
          setScreen("login");
        }}
        onFamilyMember={() => {
          setScreen("caregiver-auth");
        }}
      />
    );
  }

  // ============================================================
  // PATIENT LOGIN
  // ============================================================

  if (screen === "login") {
    return (
      <LoginScreen
        onLogin={handlePatientLogin}
        onSignup={() => {
          setScreen("signup");
        }}
        onBack={() => {
          setScreen("welcome");
        }}
        onCaregiver={() => {
          setScreen("caregiver-auth");
        }}
      />
    );
  }

  // ============================================================
  // PATIENT SIGNUP
  // ============================================================

  if (screen === "signup") {
    return (
      <SignupScreen
        onSignup={handlePatientSignup}
        onLogin={() => {
          setScreen("login");
        }}
        onBack={() => {
          setScreen("login");
        }}
      />
    );
  }

  // ============================================================
  // CAREGIVER AUTH
  // ============================================================

  if (screen === "caregiver-auth") {
    return (
      <CaregiverAuthScreen
        onBack={() => {
          setScreen("welcome");
        }}
        onSignIn={() => {
          setScreen("caregiver-login");
        }}
        onSignUp={() => {
          setScreen("caregiver-signup");
        }}
      />
    );
  }

  // ============================================================
  // CAREGIVER LOGIN
  // ============================================================

  if (screen === "caregiver-login") {
    return (
      <CaregiverLoginScreen
        onBack={() => {
          setScreen("caregiver-auth");
        }}
        onSignup={() => {
          setScreen("caregiver-signup");
        }}
        onLogin={handleCaregiverLogin}
      />
    );
  }

  // ============================================================
  // CAREGIVER SIGNUP
  // ============================================================

  if (screen === "caregiver-signup") {
    return (
      <CaregiverSignupScreen
        onBack={() => {
          setScreen("caregiver-auth");
        }}
        onLogin={() => {
          setScreen("caregiver-login");
        }}
        onSignup={handleCaregiverSignup}
      />
    );
  }

  // ============================================================
  // CAREGIVER DASHBOARD
  // ============================================================

  if (screen === "caregiver-dashboard") {
    return (
      <CaregiverDashboardScreen
        onBack={() => {
          setScreen("welcome");
        }}
        onHome={() => {
          setScreen("caregiver-dashboard");
        }}
        onSchedule={() => {
          setScreen("caregiver-reminders");
        }}
        onAlerts={() => {
          setScreen("caregiver-alerts");
        }}
        onProfile={() => {
          setScreen("caregiver-profile");
        }}
        onCognitiveProgress={() => {
          setScreen("caregiver-cognitive-progress");
        }}
        onAIAdaptation={() => {
          setScreen("caregiver-cognitive-progress");
        }}
        onRoutine={() => {
          setScreen("caregiver-reminders");
        }}
        onNotes={() => {
          setScreen("caregiver-notes");
        }}
        onPatientMemories={() => setScreen("caregiver-memory")}
        onMedicalHelp={() => setScreen("caregiver-medical-help")}
        onLogout={handleLogout}
      />
    );
  }

  if (screen === "caregiver-memory") {
    return (
      <MemoryScreen
        forCaregiver
        onBack={() => setScreen("caregiver-dashboard")}
        onHome={() => setScreen("caregiver-dashboard")}
        onGames={() => setScreen("caregiver-dashboard")}
        onSchedule={() => setScreen("caregiver-reminders")}
        onMemory={() => setScreen("caregiver-memory")}
        onProfile={() => setScreen("caregiver-profile")}
      />
    );
  }

  if (screen === "caregiver-medical-help") {
    return <CaregiverMedicalHelpScreen onBack={() => setScreen("caregiver-dashboard")} />;
  }

  // ============================================================
  // CAREGIVER REMINDERS
  // ============================================================

  if (screen === "caregiver-reminders") {
    return (
      <CaregiverRemindersScreen
        onBack={() => {
          setScreen("caregiver-dashboard");
        }}
        onHome={() => {
          setScreen("caregiver-dashboard");
        }}
        onSchedule={() => {
          setScreen("caregiver-reminders");
        }}
        onAlerts={() => {
          setScreen("caregiver-alerts");
        }}
        onProfile={() => {
          setScreen("caregiver-profile");
        }}
      />
    );
  }

  // ============================================================
  // CAREGIVER COGNITIVE PROGRESS
  // ============================================================

  if (screen === "caregiver-cognitive-progress") {
    return (
      <CognitiveProgressScreen
        onBack={() => {
          setScreen("caregiver-dashboard");
        }}
        onHome={() => {
          setScreen("caregiver-dashboard");
        }}
        onSchedule={() => {
          setScreen("caregiver-reminders");
        }}
        onMemory={() => {
          setScreen("caregiver-cognitive-progress");
        }}
        onProfile={() => {
          setScreen("caregiver-profile");
        }}
      />
    );
  }

  // ============================================================
  // CAREGIVER NOTES
  // ============================================================

  if (screen === "caregiver-notes") {
    return (
      <CaregiverNotesScreen
        onBack={() => {
          setScreen("caregiver-dashboard");
        }}
        onHome={() => {
          setScreen("caregiver-dashboard");
        }}
        onSchedule={() => {
          setScreen("caregiver-reminders");
        }}
        onMemory={() => {
          setScreen("caregiver-notes");
        }}
        onProfile={() => {
          setScreen("caregiver-profile");
        }}
        onPatientInfo={() => {
          setScreen("caregiver-profile");
        }}
      />
    );
  }

  // ============================================================
  // CAREGIVER ALERTS
  // ============================================================

  if (screen === "caregiver-alerts") {
    return (
      <CaregiverAlertsScreen
        onBack={() => {
          setScreen("caregiver-dashboard");
        }}
        onHome={() => {
          setScreen("caregiver-dashboard");
        }}
        onSchedule={() => {
          setScreen("caregiver-reminders");
        }}
        onAlerts={() => {
          setScreen("caregiver-alerts");
        }}
        onProfile={() => {
          setScreen("caregiver-profile");
        }}
      />
    );
  }

  // ============================================================
  // CAREGIVER PROFILE
  // ============================================================

  if (screen === "caregiver-profile") {
    return (
      <CaregiverProfileScreen
        onBack={() => {
          setScreen("caregiver-dashboard");
        }}
        onHome={() => {
          setScreen("caregiver-dashboard");
        }}
        onSchedule={() => {
          setScreen("caregiver-reminders");
        }}
        onAlerts={() => {
          setScreen("caregiver-alerts");
        }}
        onProfile={() => {
          setScreen("caregiver-profile");
        }}
        onLogout={handleLogout}
      />
    );
  }

  // ============================================================
  // PATIENT HOME
  // ============================================================

  if (screen === "home") {
    return (
      <HomeScreen
        profileImageUrl={patient?.profileImageUrl}
        onOpenOffline={() => setScreen("offline")}
        onHome={() => {
          setScreen("home");
        }}
        onProfile={() => {
          setScreen("profile");
        }}
        onSchedule={() => {
          setScreen("schedule");
        }}
        onMemory={() => {
          setScreen("memory");
        }}
        onGames={() => {
          setScreen("games");
        }}
        onLogout={handleLogout}
        onMedicalHelp={() => {
          setScreen("medical-help");
        }}
        onCallFamily={() => {
          setScreen("call-family");
        }}
        onCognitiveScore={() => {
          setScreen("cognitive-score");
        }}
        onVoiceAssistant={() => {
          setScreen("voice-assistant");
        }}
      />
    );
  }

  if (screen === "offline") {
    return (
      <OfflineScreen
        onBack={() => setScreen("home")}
        onHome={() => setScreen("home")}
      />
    );
  }

  // ============================================================
  // PATIENT VOICE ASSISTANT
  // ============================================================

  if (screen === "voice-assistant") {
    return (
      <VoiceAssistantScreen
        onBack={() => {
          setScreen("home");
        }}
        onProfile={() => {
          setScreen("profile");
        }}
        onMedicine={() => {
          setScreen("schedule");
        }}
        onFamily={() => {
          setScreen("call-family");
        }}
        onGame={() => {
          setScreen("games");
        }}
        onSchedule={() => {
          setScreen("schedule");
        }}
      />
    );
  }

  // ============================================================
  // PATIENT MEDICAL HELP
  // ============================================================

  if (screen === "medical-help") {
    return (
      <MedicalHelpScreen
        onBack={() => {
          setScreen("home");
        }}
        onAppointments={() => setScreen("medical-appointments")}
        onMedicalAccess={() => setScreen("medical-access")}
      />
    );
  }

  if (screen === "medical-access") {
    return <MedicalAccessScreen onBack={() => setScreen("medical-help")} />;
  }

  if (screen === "medical-appointments") {
    return <DoctorAppointmentsScreen onBack={() => setScreen("medical-help")} />;
  }

  // ============================================================
  // PATIENT CALL FAMILY
  // ============================================================

  if (screen === "call-family") {
    return (
      <CallFamilyScreen
        onBack={() => {
          setScreen("home");
        }}
      />
    );
  }

  // ============================================================
  // PATIENT COGNITIVE SCORE
  // ============================================================

  if (screen === "cognitive-score") {
    return (
      <CognitiveScoreScreen
        userId={patient?.id}
        onBack={() => {
          setScreen("home");
        }}
        onMemoryGame={() => {
          setScreen("games");
        }}
        onFamilyPhotos={() => {
          setScreen("memory");
        }}
        onStartExercise={() => {
          setScreen("games");
        }}
      />
    );
  }

  // ============================================================
  // PATIENT GAMES
  // ============================================================

  if (screen === "games") {
    return (
      <GamesScreen
        onBack={() => {
          setScreen("home");
        }}
        onHome={() => {
          setScreen("home");
        }}
        onGames={() => {
          setScreen("games");
        }}
        onSchedule={() => {
          setScreen("schedule");
        }}
        onMemory={() => {
          setScreen("memory");
        }}
        onProfile={() => {
          setScreen("profile");
        }}
        onGuessFood={() => {
          setScreen("guess-food");
        }}
        onTraditionalDress={() => {
          setScreen("traditional-dress");
        }}
        onFestivalMemory={() => {
          setScreen("festival-memory");
        }}
        onBelongsTogether={() => {
          setScreen("belongs-together");
        }}
        onSpotDifference={() => {
          setScreen("spot-difference");
        }}
        onOddOneOut={() => {
          setScreen("odd-one-out");
        }}
        onColorSequence={() => {
          setScreen("color-sequence");
        }}
        onSoundGames={() => {
          setScreen("sound-games");
        }}
        onWhatIsMissing={() => {
          setScreen("what-is-missing");
        }}
        onMemoryMatch={() => {
          setScreen("memory-match");
        }}
      />
    );
  }

  // ============================================================
  // PATIENT GAME SCREENS
  // ============================================================

  if (screen === "guess-food") {
    return (
      <GuessFoodScreen
        userId={patient?.id}
        onBack={() => {
          setScreen("games");
        }}
        onNextGame={() => {
          setScreen("games");
        }}
      />
    );
  }

  if (screen === "traditional-dress") {
    return (
      <TraditionalDressScreen
        userId={patient?.id}
        onBack={() => {
          setScreen("games");
        }}
        onNextGame={() => {
          setScreen("games");
        }}
      />
    );
  }

  if (screen === "festival-memory") {
    return (
      <FestivalMemoryScreen
        userId={patient?.id}
        onBack={() => {
          setScreen("games");
        }}
        onNextGame={() => {
          setScreen("games");
        }}
      />
    );
  }

  if (screen === "belongs-together") {
    return (
      <BelongsTogetherScreen
        userId={patient?.id}
        onBack={() => {
          setScreen("games");
        }}
        onNextGame={() => {
          setScreen("games");
        }}
      />
    );
  }

  if (screen === "spot-difference") {
    return (
      <SpotDifferenceScreen
        userId={patient?.id}
        onBack={() => {
          setScreen("games");
        }}
        onNextGame={() => {
          setScreen("games");
        }}
      />
    );
  }

  if (screen === "odd-one-out") {
    return (
      <OddOneOutScreen
        userId={patient?.id}
        onBack={() => {
          setScreen("games");
        }}
        onNextGame={() => {
          setScreen("games");
        }}
      />
    );
  }

  if (screen === "color-sequence") {
    return (
      <ColorSequenceScreen
        userId={patient?.id}
        onBack={() => {
          setScreen("games");
        }}
        onNextGame={() => {
          setScreen("games");
        }}
      />
    );
  }

  if (screen === "sound-games") {
    return (
      <SoundGamesScreen
        userId={patient?.id}
        onBack={() => {
          setScreen("games");
        }}
        onNextGame={() => {
          setScreen("games");
        }}
      />
    );
  }

  if (screen === "what-is-missing") {
    return (
      <WhatIsMissingScreen
        userId={patient?.id}
        onBack={() => {
          setScreen("games");
        }}
        onNextGame={() => {
          setScreen("games");
        }}
      />
    );
  }

  if (screen === "memory-match") {
    return (
      <MemoryMatchScreen
        userId={patient?.id}
        onBack={() => {
          setScreen("games");
        }}
        onNextGame={() => {
          setScreen("games");
        }}
      />
    );
  }

  // ============================================================
  // PATIENT SCHEDULE
  // ============================================================

  if (screen === "schedule") {
    return (
      <ScheduleScreen
        onBack={() => {
          setScreen("home");
        }}
        onHome={() => {
          setScreen("home");
        }}
        onGames={() => {
          setScreen("games");
        }}
        onProfile={() => {
          setScreen("profile");
        }}
        onMemory={() => {
          setScreen("memory");
        }}
      />
    );
  }

  // ============================================================
  // PATIENT MEMORY
  // ============================================================

  if (screen === "memory") {
    return (
      <MemoryScreen
        userId={patient?.id}
        onBack={() => {
          setScreen("home");
        }}
        onHome={() => {
          setScreen("home");
        }}
        onGames={() => {
          setScreen("games");
        }}
        onSchedule={() => {
          setScreen("schedule");
        }}
        onMemory={() => {
          setScreen("memory");
        }}
        onProfile={() => {
          setScreen("profile");
        }}
      />
    );
  }

  // ============================================================
  // PATIENT PROFILE
  // ============================================================

  if (screen === "profile") {
    return (
      <ProfileScreen
        onProfileImageChanged={handleProfileImageChanged}
        onBack={() => {
          setScreen("home");
        }}
        onHome={() => {
          setScreen("home");
        }}
        onGames={() => {
          setScreen("games");
        }}
        onSchedule={() => {
          setScreen("schedule");
        }}
        onMemory={() => {
          setScreen("memory");
        }}
        onLogout={handleLogout}
      />
    );
  }

  // ============================================================
  // FALLBACK
  // ============================================================

  return (
    <View style={styles.loadingContainer}>
      <ActivityIndicator
        size="large"
        color="#3F6F45"
      />
    </View>
  );
}

// ============================================================
// ROOT APP
// ============================================================

export default function App() {
  return (
    <SafeAreaProvider>
      <AppContent />
    </SafeAreaProvider>
  );
}

// ============================================================
// STYLES
// ============================================================

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    backgroundColor: "#FBF9F1",
    alignItems: "center",
    justifyContent: "center",
  },
});
