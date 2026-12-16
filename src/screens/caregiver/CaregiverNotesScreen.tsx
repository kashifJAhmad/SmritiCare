import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Alert,
    ActivityIndicator,
    Image,
    Modal,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { API_BASE_URL } from '../../constants/api';
import { getToken } from '../../services/authStorage';
import { apiFetch } from '../../services/offlineApi';

type CaregiverNotesScreenProps = {
    onBack?: () => void;
    onHome?: () => void;
    onSchedule?: () => void;
    onMemory?: () => void;
    onProfile?: () => void;
    onPatientInfo?: () => void;
    onAddObservation?: () => void;
};

type FilterType = 'all' | 'cognitive' | 'routine' | 'sleep';

const SYSTEM_FONT = Platform.select({ android: 'sans-serif', ios: undefined, default: undefined });

const COLORS = {
    background: '#FCF9F8',
    surface: '#FCF9F8',
    surfaceLowest: '#FFFFFF',
    surfaceLow: '#F6F3F2',
    surfaceContainer: '#F0EDED',
    surfaceHigh: '#EAE7E7',

    primary: '#00450D',
    primaryContainer: '#1B5E20',
    primaryFixed: '#ACF4A4',
    primaryFixedDim: '#91D78A',
    onPrimary: '#FFFFFF',
    onPrimaryFixed: '#002203',
    onPrimaryContainer: '#90D689',

    secondary: '#556158',
    secondaryContainer: '#D9E6DA',
    onSecondary: '#FFFFFF',
    onSecondaryContainer: '#5B675E',
    onSecondaryFixed: '#131E17',

    tertiary: '#721900',
    tertiaryContainer: '#9B2500',
    tertiaryFixed: '#FFDBD1',
    onTertiaryFixed: '#3B0800',

    onSurface: '#1B1C1C',
    onSurfaceVariant: '#41493E',

    outline: '#717A6D',
    outlineVariant: '#C0C9BB',
};

type Note = {
    id: number;
    category: FilterType;
    accent: string;
    time: string;
    tag: string;
    tagBackground: string;
    tagText: string;
    text: string;
    author: string;
    role: string;
    image?: string;
    initials?: string;
    icon?: string;
};

const NOTES: Note[] = [];

const FILTERS: { key: FilterType; label: string }[] = [
    { key: 'all', label: 'All Notes' },
    { key: 'cognitive', label: 'Cognitive Mood' },
    { key: 'routine', label: 'Daily Routine' },
    { key: 'sleep', label: 'Sleep & Rest' },
];

export default function CaregiverNotesScreen({
    onBack,
    onHome,
    onSchedule,
    onMemory,
    onProfile,
    onPatientInfo,
    onAddObservation,
}: CaregiverNotesScreenProps) {
    const insets = useSafeAreaInsets();

    const [selectedFilter, setSelectedFilter] =
        useState<FilterType>('all');

    const [likedNotes, setLikedNotes] = useState<number[]>([]);
    const [acknowledgedNotes, setAcknowledgedNotes] =
        useState<number[]>([]);
    const [patientRows, setPatientRows] = useState<Array<{ id: string; patientId: string; patient?: { fullName?: string } }>>([]);
    const [selectedPatientId, setSelectedPatientId] = useState('');
    const [serverObservations, setServerObservations] = useState<Array<{ id: string; text: string; category: string | null; createdAt: string }>>([]);
    const [observationAudit, setObservationAudit] = useState<Record<string, Array<{ id: string; recordType: string; reason: string | null; createdAt: string }>>>({});
    const [observationsLoading, setObservationsLoading] = useState(false);
    const [observationModal, setObservationModal] = useState(false);
    const [observationText, setObservationText] = useState('');
    const [observationCategory, setObservationCategory] = useState('Daily activity');
    const [observationBusy, setObservationBusy] = useState(false);

    useEffect(() => {
        let active = true;
        void (async () => {
            try {
                const token = await getToken();
                if (!token) return;
                const response = await apiFetch(`${API_BASE_URL}/api/caregiver-connections/patients`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
                const result = await response.json();
                if (active && response.ok && result.success) {
                    const rows = Array.isArray(result.patients) ? result.patients : [];
                    setPatientRows(rows);
                    if (rows[0]) setSelectedPatientId(rows[0].patientId);
                }
            } catch (error) { console.warn('Unable to load observation patients:', error); }
        })();
        return () => { active = false; };
    }, []);

    const reloadObservations = useCallback(async () => {
        if (!selectedPatientId) { setServerObservations([]); return; }
        const token = await getToken();
        if (!token) return;
        setObservationsLoading(true);
        try {
            const response = await apiFetch(`${API_BASE_URL}/api/caregiver-ecosystem/patients/${encodeURIComponent(selectedPatientId)}/observations`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
            const result = await response.json();
            if (!response.ok || !result.success) throw new Error(result.message || 'Unable to load private observations.');
            setServerObservations(Array.isArray(result.observations) ? result.observations : []);
        } catch (error) { Alert.alert('Observations', error instanceof Error ? error.message : 'Unable to load observations.'); }
        finally { setObservationsLoading(false); }
    }, [selectedPatientId]);

    useEffect(() => { void reloadObservations(); }, [reloadObservations]);

    const toggleObservationAudit = async (observationId: string) => {
        if (observationAudit[observationId]) {
            setObservationAudit(current => { const next = { ...current }; delete next[observationId]; return next; });
            return;
        }
        try {
            const token = await getToken();
            if (!token || !selectedPatientId) throw new Error('Please log in again.');
            const response = await apiFetch(`${API_BASE_URL}/api/caregiver-ecosystem/patients/${encodeURIComponent(selectedPatientId)}/observations/${encodeURIComponent(observationId)}/audit`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
            const result = await response.json();
            if (!response.ok || !result.success) throw new Error(result.message || 'Unable to load observation history.');
            setObservationAudit(current => ({ ...current, [observationId]: Array.isArray(result.audit) ? result.audit : [] }));
        } catch (error) { Alert.alert('Observation history', error instanceof Error ? error.message : 'Unable to load observation history.'); }
    };

    const filteredNotes = useMemo(() => {
        if (selectedFilter === 'all') {
            return NOTES;
        }

        return NOTES.filter(
            note => note.category === selectedFilter,
        );
    }, [selectedFilter]);

    const handleAddObservation = () => {
        if (onAddObservation) onAddObservation();
        else if (selectedPatientId) setObservationModal(true);
        else Alert.alert('No connected patient', 'Connect a patient before adding a private observation.');
    };

    const saveObservation = async () => {
        if (!selectedPatientId || !observationText.trim() || observationBusy) return;
        setObservationBusy(true);
        try {
            const token = await getToken();
            if (!token) throw new Error('Please log in again.');
            const response = await apiFetch(`${API_BASE_URL}/api/caregiver-ecosystem/patients/${encodeURIComponent(selectedPatientId)}/observations`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ text: observationText.trim(), category: observationCategory }) });
            const result = await response.json();
            if (!response.ok || !result.success) throw new Error(result.message || 'Unable to save observation.');
            setObservationText(''); setObservationModal(false); await reloadObservations();
            Alert.alert('Saved', 'Private caregiver observation saved. It is visible only to your caregiver account.');
        } catch (error) { Alert.alert('Could not save', error instanceof Error ? error.message : 'Unable to save observation.'); }
        finally { setObservationBusy(false); }
    };

    const toggleLike = (noteId: number) => {
        setLikedNotes(current =>
            current.includes(noteId)
                ? current.filter(id => id !== noteId)
                : [...current, noteId],
        );
    };

    const acknowledge = (noteId: number) => {
        setAcknowledgedNotes(current =>
            current.includes(noteId)
                ? current.filter(id => id !== noteId)
                : [...current, noteId],
        );
    };

    return (
        <View style={styles.screen}>
            {/* Header */}
            <View
                style={[
                    styles.header,
                    {
                        paddingTop: insets.top,
                    },
                ]}
            >
                <View style={styles.headerInner}>
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Go back"
                        onPress={onBack}
                        style={({ pressed }) => [
                            styles.headerButton,
                            pressed && styles.pressed,
                        ]}
                    >
                        <MaterialIcons
                            name="arrow-back"
                            size={28}
                            color={COLORS.onSurface}
                        />
                    </Pressable>

                    <Text
                        numberOfLines={1}
                        style={styles.headerTitle}
                    >
                        SmritiCare
                    </Text>

                    <View style={styles.profileCircle}>
                        <MaterialIcons
                            name="person"
                            size={18}
                            color={COLORS.onPrimary}
                        />
                    </View>
                </View>
            </View>

            {/* Main content */}
            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={[
                    styles.content,
                    {
                        paddingBottom: 120 + insets.bottom,
                    },
                ]}
            >
                {/* Patient Profile Chip */}
                <View style={styles.patientChip}>
                    <View style={styles.patientInfo}>
                        <View style={styles.patientAvatarWrapper}>
                            <View style={styles.patientAvatarPlaceholder}><MaterialIcons name="person" size={24} color={COLORS.primary} /></View>

                            <View style={styles.onlineIndicator} />
                        </View>

                        <View style={styles.patientTextContainer}>
                            <View style={styles.patientNameRow}>
                                <Text style={styles.patientName}>
                                    Connected patient
                                </Text>

                            </View>

                            <View style={styles.monitoringRow}>
                                <MaterialIcons
                                    name="verified-user"
                                    size={16}
                                    color={COLORS.primary}
                                />

                                <Text style={styles.monitoringText}>
                                    Patient-linked notes
                                </Text>
                            </View>
                        </View>
                    </View>

                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="View connected patient information"
                        onPress={onPatientInfo}
                        style={({ pressed }) => [
                            styles.infoButton,
                            pressed && styles.pressed,
                        ]}
                    >
                        <MaterialIcons
                            name="info"
                            size={20}
                            color={COLORS.onSurfaceVariant}
                        />
                    </Pressable>
                </View>

                <View style={{ marginBottom: 16, padding: 16, backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: COLORS.outlineVariant }}>
                    <Text style={{ color: COLORS.onSurface, fontSize: 19, fontWeight: '700', marginBottom: 10 }}>Private observations</Text>
                    {patientRows.length > 1 ? <ScrollView horizontal showsHorizontalScrollIndicator={false}>{patientRows.map((row) => <Pressable key={row.id} onPress={() => setSelectedPatientId(row.patientId)} style={{ marginRight: 8, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, backgroundColor: selectedPatientId === row.patientId ? COLORS.secondaryContainer : COLORS.surfaceLow }}><Text style={{ color: COLORS.onSurface, fontWeight: '600' }}>{row.patient?.fullName || 'Patient'}</Text></Pressable>)}</ScrollView> : null}
                    <Text style={{ color: COLORS.secondary, marginTop: 8 }}>Only observations written by this caregiver are shown here.</Text>
                    {observationsLoading ? <ActivityIndicator style={{ margin: 18 }} color={COLORS.primary} /> : serverObservations.length ? serverObservations.map((item) => <View key={item.id} style={{ marginTop: 12, padding: 13, backgroundColor: COLORS.surfaceLow, borderRadius: 12 }}><Text style={{ color: COLORS.primary, fontSize: 12, fontWeight: '700' }}>{item.category || 'General care'}</Text><Text style={{ color: COLORS.onSurface, fontSize: 16, marginTop: 5 }}>{item.text}</Text><Text style={{ color: COLORS.secondary, fontSize: 12, marginTop: 6 }}>{new Date(item.createdAt).toLocaleString()}</Text><Pressable accessibilityRole="button" onPress={() => void toggleObservationAudit(item.id)}><Text style={{ color: COLORS.primary, marginTop: 8, fontWeight: '700' }}>{observationAudit[item.id] ? 'Hide edit history' : 'View edit history'}</Text></Pressable>{observationAudit[item.id]?.map(entry => <Text key={entry.id} style={{ color: COLORS.secondary, marginTop: 5 }}>{entry.recordType.replace(/_/g, ' ')}{entry.reason ? ` · ${entry.reason}` : ''} · {new Date(entry.createdAt).toLocaleString()}</Text>)}</View>) : <Text style={{ color: COLORS.secondary, marginTop: 12 }}>{selectedPatientId ? 'No private observations have been saved yet.' : 'No connected patient is available.'}</Text>}
                </View>

                {/* Add Observation */}
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Add caregiver observation"
                    onPress={handleAddObservation}
                    style={({ pressed }) => [
                        styles.addObservationButton,
                        pressed &&
                        styles.buttonPressed,
                    ]}
                >
                    <MaterialIcons
                        name="add-circle"
                        size={24}
                        color={COLORS.onPrimary}
                    />

                    <Text style={styles.addObservationText}>
                        '+ Add Caregiver Observation'
                    </Text>
                </Pressable>

                {/* Filter chips */}
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.filterContainer}
                >
                    {FILTERS.map(filter => {
                        const active =
                            selectedFilter === filter.key;

                        return (
                            <Pressable
                                key={filter.key}
                                accessibilityRole="button"
                                accessibilityState={{
                                    selected: active,
                                }}
                                onPress={() =>
                                    setSelectedFilter(filter.key)
                                }
                                style={({ pressed }) => [
                                    styles.filterChip,
                                    active
                                        ? styles.filterChipActive
                                        : styles.filterChipInactive,
                                    pressed && styles.pressed,
                                ]}
                            >
                                <Text
                                    style={[
                                        styles.filterText,
                                        active
                                            ? styles.filterTextActive
                                            : styles.filterTextInactive,
                                    ]}
                                >
                                    {filter.label}
                                </Text>

                                {filter.key === 'all' && active && (
                                    <View style={styles.filterDot} />
                                )}
                            </Pressable>
                        );
                    })}
                </ScrollView>

                {/* Micro metrics */}
                <View style={styles.metricsRow}>
                    <View style={styles.microMetric}>
                        <View style={styles.metricIconSecondary}>
                            <MaterialIcons
                                name="psychology"
                                size={22}
                                color={COLORS.primary}
                            />
                        </View>

                        <View style={styles.metricText}>
                            <Text style={styles.metricLabel}>
                                Cognitive Alertness
                            </Text>

                            <Text style={styles.metricValue}>
                                Not connected to records
                            </Text>
                        </View>
                    </View>

                    <View style={styles.microMetric}>
                        <View style={styles.metricIconPrimary}>
                            <MaterialIcons
                                name="check-circle"
                                size={22}
                                color={COLORS.primary}
                            />
                        </View>

                        <View style={styles.metricText}>
                            <Text style={styles.metricLabel}>
                                Medication Adherence
                            </Text>

                            <Text
                                style={[
                                    styles.metricValue,
                                    styles.metricValuePrimary,
                                ]}
                            >
                                Observation saving unavailable
                            </Text>
                        </View>
                    </View>
                </View>

                {/* Timeline */}
                <View style={styles.timelineSection}>
                    <View style={styles.timelineHeader}>
                        <Text style={styles.timelineTitle}>
                            Timeline Log
                        </Text>

                        <Text style={styles.observationCount}>
                            {filteredNotes.length} observations logged
                        </Text>
                    </View>

                    {filteredNotes.length === 0 ? (
                        <View style={styles.emptyState}>
                            <MaterialIcons
                                name="event-note"
                                size={38}
                                color={COLORS.secondary}
                            />

                            <Text style={styles.emptyTitle}>
                                No observations in this category
                            </Text>

                            <Text style={styles.emptyText}>
                                Caregiver notes matching this filter
                                will appear here.
                            </Text>
                        </View>
                    ) : (
                        filteredNotes.map(note => (
                            <TimelineCard
                                key={note.id}
                                note={note}
                                liked={likedNotes.includes(note.id)}
                                acknowledged={acknowledgedNotes.includes(
                                    note.id,
                                )}
                                onLike={() =>
                                    toggleLike(note.id)
                                }
                                onAcknowledge={() =>
                                    acknowledge(note.id)
                                }
                            />
                        ))
                    )}
                </View>

                {/* Privacy */}
                <View style={styles.privacyCard}>
                    <View style={styles.lockCircle}>
                        <MaterialIcons
                            name="lock"
                            size={18}
                            color={COLORS.primary}
                        />
                    </View>

                    <Text style={styles.privacyText}>
                        Private observations are visible only to the caregiver who wrote them. They are care notes, not medical diagnoses.
                    </Text>
                </View>
            </ScrollView>

            {/* Bottom navigation */}
            <View
                style={[
                    styles.bottomNav,
                    {
                        paddingBottom: Math.max(
                            insets.bottom,
                            8,
                        ),
                    },
                ]}
            >
                <View style={styles.bottomNavInner}>
                    <NavItem
                        icon="home"
                        label="Home"
                        onPress={onHome}
                    />

                    <NavItem
                        icon="notifications-active"
                        label="Remind"
                        onPress={onSchedule}
                    />

                    <NavItem
                        icon="psychology"
                        label="Memory"
                        active
                        onPress={onMemory}
                    />

                    <NavItem
                        icon="person"
                        label="Profile"
                        onPress={onProfile}
                    />
                </View>
            </View>

            <Modal visible={observationModal} transparent animationType="slide" onRequestClose={() => setObservationModal(false)}>
                <View style={{ flex: 1, justifyContent: 'center', padding: 20, backgroundColor: '#0008' }}>
                    <View style={{ padding: 20, borderRadius: 20, backgroundColor: '#FFFFFF' }}>
                        <Text style={{ color: COLORS.onSurface, fontSize: 22, fontWeight: '700' }}>Add private observation</Text>
                        <Text style={{ color: COLORS.secondary, marginTop: 6, marginBottom: 14 }}>This note is visible only to your caregiver account.</Text>
                        <TextInput value={observationCategory} onChangeText={setObservationCategory} placeholder="Category, e.g. Daily activity" maxLength={80} style={{ borderWidth: 1, borderColor: COLORS.outlineVariant, borderRadius: 12, padding: 12, marginBottom: 10, color: COLORS.onSurface }} />
                        <TextInput value={observationText} onChangeText={setObservationText} placeholder="Describe what you observed" multiline maxLength={5000} textAlignVertical="top" style={{ minHeight: 120, borderWidth: 1, borderColor: COLORS.outlineVariant, borderRadius: 12, padding: 12, color: COLORS.onSurface }} />
                        <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
                            <Pressable onPress={() => setObservationModal(false)} style={{ flex: 1, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: COLORS.outlineVariant, alignItems: 'center' }}><Text style={{ color: COLORS.primary, fontWeight: '700' }}>Cancel</Text></Pressable>
                            <Pressable disabled={observationBusy || !observationText.trim()} onPress={() => void saveObservation()} style={{ flex: 1, padding: 14, borderRadius: 12, backgroundColor: COLORS.primary, alignItems: 'center', opacity: observationBusy || !observationText.trim() ? 0.6 : 1 }}><Text style={{ color: '#FFFFFF', fontWeight: '700' }}>{observationBusy ? 'Saving…' : 'Save note'}</Text></Pressable>
                        </View>
                    </View>
                </View>
            </Modal>
        </View>
    );
}

/* -------------------------------------------------------------------------- */
/* Timeline Card                                                              */
/* -------------------------------------------------------------------------- */

type TimelineCardProps = {
    note: Note;
    liked: boolean;
    acknowledged: boolean;
    onLike: () => void;
    onAcknowledge: () => void;
};

function TimelineCard({
    note,
    liked,
    acknowledged,
    onLike,
    onAcknowledge,
}: TimelineCardProps) {
    return (
        <View style={styles.timelineCard}>
            <View
                style={[
                    styles.timelineAccent,
                    { backgroundColor: note.accent },
                ]}
            />

            <View style={styles.noteContent}>
                {/* Time + category */}
                <View style={styles.noteTopRow}>
                    <View style={styles.noteTimeRow}>
                        {note.id === 1 && (
                            <View style={styles.pulseDot} />
                        )}

                        <Text style={styles.noteTime}>
                            {note.time}
                        </Text>
                    </View>

                    <View
                        style={[
                            styles.noteTag,
                            {
                                backgroundColor:
                                    note.tagBackground,
                            },
                        ]}
                    >
                        <Text
                            style={[
                                styles.noteTagText,
                                {
                                    color: note.tagText,
                                },
                            ]}
                        >
                            {note.tag}
                        </Text>
                    </View>
                </View>

                {/* Observation */}
                <Text style={styles.noteText}>
                    {note.text}
                </Text>

                {/* Author + action */}
                <View style={styles.noteFooter}>
                    <View style={styles.authorRow}>
                        {note.image ? (
                            <Image
                                source={{ uri: note.image }}
                                style={styles.authorAvatar}
                            />
                        ) : (
                            <View style={styles.initialAvatar}>
                                <Text style={styles.initialText}>
                                    {note.initials}
                                </Text>
                            </View>
                        )}

                        <Text
                            numberOfLines={2}
                            style={styles.authorText}
                        >
                            By {note.author}{' '}
                            <Text style={styles.authorRole}>
                                ({note.role})
                            </Text>
                        </Text>
                    </View>

                    {note.id === 1 && (
                        <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={
                                liked
                                    ? 'Remove heart from observation'
                                    : 'Heart observation'
                            }
                            onPress={onLike}
                            style={({ pressed }) => [
                                styles.actionButton,
                                pressed && styles.pressed,
                            ]}
                        >
                            <MaterialIcons
                                name="favorite"
                                size={18}
                                color={
                                    liked
                                        ? COLORS.tertiaryContainer
                                        : COLORS.primary
                                }
                            />
                        </Pressable>
                    )}

                    {note.id === 2 && (
                        <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={
                                acknowledged
                                    ? 'Remove acknowledgement'
                                    : 'Acknowledge observation'
                            }
                            onPress={onAcknowledge}
                            style={({ pressed }) => [
                                styles.actionButton,
                                pressed && styles.pressed,
                            ]}
                        >
                            <MaterialIcons
                                name="thumb-up"
                                size={18}
                                color={
                                    acknowledged
                                        ? COLORS.primary
                                        : COLORS.secondary
                                }
                            />
                        </Pressable>
                    )}

                    {note.icon && (
                        <MaterialIcons
                            name={note.icon}
                            size={18}
                            color={COLORS.tertiary}
                        />
                    )}
                </View>
            </View>
        </View>
    );
}

/* -------------------------------------------------------------------------- */
/* Navigation                                                                 */
/* -------------------------------------------------------------------------- */

type NavItemProps = {
    icon: string;
    label: string;
    active?: boolean;
    onPress?: () => void;
};

function NavItem({
    icon,
    label,
    active = false,
    onPress,
}: NavItemProps) {
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={label}
            onPress={onPress}
            style={({ pressed }) => [
                styles.navItem,
                pressed && styles.pressed,
            ]}
        >
            <MaterialIcons
                name={icon}
                size={28}
                color={
                    active
                        ? COLORS.primary
                        : COLORS.onSurfaceVariant
                }
            />

            <Text
                style={[
                    styles.navLabel,
                    active && styles.navLabelActive,
                ]}
            >
                {label}
            </Text>

            {active && <View style={styles.activeIndicator} />}
        </Pressable>
    );
}

/* -------------------------------------------------------------------------- */
/* Styles                                                                     */
/* -------------------------------------------------------------------------- */

const styles = StyleSheet.create({
    screen: {
        flex: 1,
        backgroundColor: COLORS.background,
    },

    /* Header */
    header: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 20,
        backgroundColor: 'rgba(252, 249, 248, 0.96)',
        shadowColor: '#000000',
        shadowOpacity: 0.04,
        shadowRadius: 8,
        shadowOffset: {
            width: 0,
            height: 1,
        },
        elevation: 3,
    },

    headerInner: {
        height: 64,
        paddingHorizontal: 16,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },

    headerButton: {
        width: 48,
        height: 48,
        borderRadius: 24,
        alignItems: 'center',
        justifyContent: 'center',
    },

    headerTitle: {
        flex: 1,
        marginHorizontal: 8,
        textAlign: 'center',
        color: COLORS.primary,
        fontFamily: SYSTEM_FONT,
        fontSize: 28,
        lineHeight: 34,
        fontWeight: '700',
        letterSpacing: -0.5,
    },

    profileCircle: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: COLORS.primary,
        alignItems: 'center',
        justifyContent: 'center',
    },

    /* Content */
    content: {
        width: '100%',
        maxWidth: 448,
        alignSelf: 'center',
        paddingTop: 84,
        paddingHorizontal: 20,
    },

    /* Patient chip */
    patientChip: {
        minHeight: 82,
        padding: 16,
        backgroundColor: COLORS.surfaceLow,
        borderRadius: 12,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        shadowColor: '#000000',
        shadowOpacity: 0.035,
        shadowRadius: 5,
        shadowOffset: {
            width: 0,
            height: 2,
        },
        elevation: 1,
        marginBottom: 20,
    },

    patientInfo: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
    },

    patientAvatarWrapper: {
        position: 'relative',
        marginRight: 12,
    },

    patientAvatar: {
        width: 56,
        height: 56,
        borderRadius: 28,
    },

    patientAvatarPlaceholder: {
        width: 56,
        height: 56,
        borderRadius: 28,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: COLORS.secondaryContainer,
    },

    onlineIndicator: {
        position: 'absolute',
        right: 0,
        bottom: 0,
        width: 16,
        height: 16,
        borderRadius: 8,
        backgroundColor: COLORS.primary,
        borderWidth: 2,
        borderColor: COLORS.surfaceLow,
    },

    patientTextContainer: {
        flex: 1,
    },

    patientNameRow: {
        flexDirection: 'row',
        alignItems: 'baseline',
        flexWrap: 'wrap',
    },

    patientName: {
        color: COLORS.onSurface,
        fontFamily: SYSTEM_FONT,
        fontSize: 17,
        lineHeight: 22,
        fontWeight: '700',
    },

    patientAge: {
        marginLeft: 5,
        color: COLORS.secondary,
        fontFamily: SYSTEM_FONT,
        fontSize: 13,
        lineHeight: 18,
        fontWeight: '500',
    },

    monitoringRow: {
        marginTop: 2,
        flexDirection: 'row',
        alignItems: 'center',
    },

    monitoringText: {
        marginLeft: 4,
        color: COLORS.secondary,
        fontFamily: SYSTEM_FONT,
        fontSize: 13,
        lineHeight: 18,
        fontWeight: '500',
    },

    infoButton: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: COLORS.surfaceContainer,
        alignItems: 'center',
        justifyContent: 'center',
        marginLeft: 8,
    },

    /* Add observation */
    addObservationButton: {
        width: '100%',
        minHeight: 56,
        borderRadius: 12,
        backgroundColor: COLORS.primary,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 16,
        gap: 10,
        shadowColor: '#000000',
        shadowOpacity: 0.08,
        shadowRadius: 5,
        shadowOffset: {
            width: 0,
            height: 2,
        },
        elevation: 2,
        marginBottom: 12,
    },

    addObservationButtonPressed: {
        backgroundColor: COLORS.primaryContainer,
    },

    addObservationText: {
        color: COLORS.onPrimary,
        fontFamily: SYSTEM_FONT,
        fontSize: 18,
        lineHeight: 24,
        fontWeight: '600',
    },

    buttonPressed: {
        transform: [{ scale: 0.98 }],
    },

    /* Filters */
    filterContainer: {
        paddingVertical: 4,
        gap: 10,
        paddingRight: 4,
        marginBottom: 12,
    },

    filterChip: {
        minHeight: 40,
        borderRadius: 999,
        paddingHorizontal: 16,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
    },

    filterChipActive: {
        backgroundColor: COLORS.primary,
        shadowColor: '#000000',
        shadowOpacity: 0.05,
        shadowRadius: 3,
        shadowOffset: {
            width: 0,
            height: 1,
        },
        elevation: 1,
    },

    filterChipInactive: {
        backgroundColor: COLORS.surfaceContainer,
    },

    filterText: {
        fontFamily: SYSTEM_FONT,
        fontSize: 15,
        lineHeight: 20,
        fontWeight: '600',
    },

    filterTextActive: {
        color: COLORS.onPrimary,
    },

    filterTextInactive: {
        color: COLORS.onSurfaceVariant,
    },

    filterDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: COLORS.primaryFixed,
        marginLeft: 6,
    },

    /* Metrics */
    metricsRow: {
        flexDirection: 'row',
        gap: 12,
        marginBottom: 20,
    },

    microMetric: {
        flex: 1,
        minHeight: 76,
        padding: 14,
        backgroundColor: COLORS.surfaceLowest,
        borderRadius: 12,
        flexDirection: 'row',
        alignItems: 'center',
        shadowColor: '#000000',
        shadowOpacity: 0.035,
        shadowRadius: 5,
        shadowOffset: {
            width: 0,
            height: 2,
        },
        elevation: 1,
    },

    metricIconSecondary: {
        width: 40,
        height: 40,
        borderRadius: 8,
        backgroundColor: COLORS.secondaryContainer,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 10,
    },

    metricIconPrimary: {
        width: 40,
        height: 40,
        borderRadius: 8,
        backgroundColor: COLORS.primaryFixed,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 10,
    },

    metricText: {
        flex: 1,
    },

    metricLabel: {
        color: COLORS.secondary,
        fontFamily: SYSTEM_FONT,
        fontSize: 12,
        lineHeight: 16,
        fontWeight: '600',
    },

    metricValue: {
        marginTop: 2,
        color: COLORS.onSurface,
        fontFamily: SYSTEM_FONT,
        fontSize: 16,
        lineHeight: 21,
        fontWeight: '700',
    },

    metricValuePrimary: {
        color: COLORS.primary,
    },

    /* Timeline */
    timelineSection: {
        marginBottom: 20,
    },

    timelineHeader: {
        paddingHorizontal: 4,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 12,
    },

    timelineTitle: {
        color: COLORS.onSurface,
        fontFamily: SYSTEM_FONT,
        fontSize: 20,
        lineHeight: 26,
        fontWeight: '700',
        letterSpacing: -0.2,
    },

    observationCount: {
        color: COLORS.secondary,
        fontFamily: SYSTEM_FONT,
        fontSize: 13,
        lineHeight: 18,
        fontWeight: '600',
    },

    timelineCard: {
        width: '100%',
        backgroundColor: COLORS.surfaceLowest,
        borderRadius: 12,
        overflow: 'hidden',
        flexDirection: 'row',
        marginBottom: 16,
        shadowColor: '#000000',
        shadowOpacity: 0.035,
        shadowRadius: 5,
        shadowOffset: {
            width: 0,
            height: 2,
        },
        elevation: 1,
    },

    timelineAccent: {
        width: 8,
    },

    noteContent: {
        flex: 1,
        padding: 16,
    },

    noteTopRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        marginBottom: 12,
    },

    noteTimeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flexShrink: 1,
    },

    pulseDot: {
        width: 10,
        height: 10,
        borderRadius: 5,
        backgroundColor: COLORS.primary,
        marginRight: 8,
    },

    noteTime: {
        color: COLORS.secondary,
        fontFamily: SYSTEM_FONT,
        fontSize: 14,
        lineHeight: 19,
        fontWeight: '600',
    },

    noteTag: {
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 5,
        maxWidth: '55%',
    },

    noteTagText: {
        fontFamily: SYSTEM_FONT,
        fontSize: 12,
        lineHeight: 16,
        fontWeight: '600',
        textAlign: 'center',
    },

    noteText: {
        color: COLORS.onSurface,
        fontFamily: SYSTEM_FONT,
        fontSize: 16,
        lineHeight: 24,
        fontWeight: '400',
        marginBottom: 12,
    },

    noteFooter: {
        paddingTop: 8,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },

    authorRow: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        marginRight: 8,
    },

    authorAvatar: {
        width: 28,
        height: 28,
        borderRadius: 14,
        marginRight: 8,
    },

    initialAvatar: {
        width: 28,
        height: 28,
        borderRadius: 14,
        backgroundColor: COLORS.secondary,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 8,
    },

    initialText: {
        color: COLORS.onSecondary,
        fontFamily: SYSTEM_FONT,
        fontSize: 12,
        lineHeight: 16,
        fontWeight: '700',
    },

    authorText: {
        flex: 1,
        color: COLORS.onSurfaceVariant,
        fontFamily: SYSTEM_FONT,
        fontSize: 13,
        lineHeight: 18,
        fontWeight: '600',
    },

    authorRole: {
        color: COLORS.secondary,
        fontWeight: '400',
    },

    actionButton: {
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
    },

    /* Empty state */
    emptyState: {
        backgroundColor: COLORS.surfaceLowest,
        borderRadius: 12,
        padding: 28,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 16,
    },

    emptyTitle: {
        marginTop: 10,
        color: COLORS.onSurface,
        fontFamily: SYSTEM_FONT,
        fontSize: 18,
        lineHeight: 24,
        fontWeight: '700',
        textAlign: 'center',
    },

    emptyText: {
        marginTop: 5,
        color: COLORS.onSurfaceVariant,
        fontFamily: SYSTEM_FONT,
        fontSize: 15,
        lineHeight: 21,
        textAlign: 'center',
    },

    /* Privacy */
    privacyCard: {
        padding: 16,
        backgroundColor: COLORS.surfaceLow,
        borderRadius: 12,
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
        shadowColor: '#000000',
        shadowOpacity: 0.035,
        shadowRadius: 5,
        shadowOffset: {
            width: 0,
            height: 2,
        },
        elevation: 1,
    },

    lockCircle: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: COLORS.secondaryContainer,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 1,
    },

    privacyText: {
        flex: 1,
        color: COLORS.onSurfaceVariant,
        fontFamily: SYSTEM_FONT,
        fontSize: 13,
        lineHeight: 19,
        fontWeight: '600',
    },

    /* Bottom nav */
    bottomNav: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 30,
        backgroundColor: 'rgba(252, 249, 248, 0.96)',
        shadowColor: '#000000',
        shadowOpacity: 0.04,
        shadowRadius: 16,
        shadowOffset: {
            width: 0,
            height: -4,
        },
        elevation: 8,
    },

    bottomNavInner: {
        height: 80,
        maxWidth: 448,
        width: '100%',
        alignSelf: 'center',
        paddingHorizontal: 8,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-around',
    },

    navItem: {
        minWidth: 56,
        minHeight: 56,
        alignItems: 'center',
        justifyContent: 'center',
    },

    navLabel: {
        marginTop: 2,
        color: COLORS.onSurfaceVariant,
        fontFamily: SYSTEM_FONT,
        fontSize: 14,
        lineHeight: 18,
        fontWeight: '600',
    },

    navLabelActive: {
        color: COLORS.primary,
        fontWeight: '700',
    },

    activeIndicator: {
        width: 32,
        height: 4,
        borderRadius: 999,
        backgroundColor: COLORS.primary,
        marginTop: 2,
    },

    pressed: {
        opacity: 0.75,
    },
});
