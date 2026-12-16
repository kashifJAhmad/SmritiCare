import { apiFetch } from '../../services/offlineApi';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';

import Ionicons from 'react-native-vector-icons/Ionicons';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { SafeAreaView } from 'react-native-safe-area-context';


import QuickAssist from '../../components/QuickAssist';
import PatientBottomNav, { PATIENT_BOTTOM_CONTENT_CLEARANCE } from '../../components/PatientBottomNav';
import { useForegroundRefresh } from '../../hooks/useForegroundRefresh';

import { getToken } from '../../services/authStorage';
import { API_BASE_URL } from '../../constants/api';
import {
  getLocalTasks,
  createTaskLocally,
  toggleTaskCompletionLocally,
  deleteTaskLocally,
  upsertServerTasks,
} from '../../database/repositories/taskRepository';
import { syncManager } from '../../services/syncManager';

// ============================================================
// TYPES
// ============================================================

type ScheduleScreenProps = {
  userId?: string;
  onBack?: () => void;
  onHome?: () => void;
  onGames?: () => void;
  onSchedule?: () => void;
  onMemory?: () => void;
  onProfile?: () => void;
  onVoiceAssistant?: () => void;
};

type RepeatType =
  | 'NONE'
  | 'DAILY'
  | 'WEEKLY'
  | 'MONTHLY';

type ApiTask = {
  id: string;
  title: string;
  description: string | null;
  category: string | null;
  scheduledAt: string;
  completed: boolean;
  reminderEnabled: boolean;
  repeatType?: RepeatType | string;
  createdAt: string;
  updatedAt: string;
};

type Task = {
  id: string;
  title: string;
  time: string;
  icon: string;
  section: 'Morning' | 'Afternoon' | 'Evening';
  completed: boolean;
  style: 'red' | 'blue' | 'green';
  scheduledAt: string;
  description: string | null;
  category: string | null;
  reminderEnabled: boolean;
  repeatType: RepeatType;
};

// ============================================================
// COLORS
// ============================================================

const COLORS = {
  background: '#FBF9F1',
  surface: '#FFFFFF',
  surfaceLow: '#F1F0E7',
  surfaceVariant: '#D9DDD4',

  primary: '#3F6F45',
  primaryContainer: '#315A36',
  onPrimary: '#FFFFFF',
  onPrimaryContainer: '#D7E7D2',

  secondary: '#8A6040',
  secondaryContainer: '#E9D7C5',
  onSecondaryContainer: '#68472F',

  tertiary: '#A65D43',
  tertiaryContainer: '#E7C9B9',

  error: '#BA1A1A',
  errorContainer: '#FFDAD6',
  onErrorContainer: '#93000A',

  onSurface: '#1B1C17',
  onSurfaceVariant: '#565A52',

  outline: '#72766D',
  outlineVariant: '#CDD2C8',

  primaryFixed: '#B9D2B3',
};

// ============================================================
// HELPERS
// ============================================================

function formatTaskTime(
  dateString: string,
): string {
  const date = new Date(dateString);

  if (Number.isNaN(date.getTime())) {
    return 'Time unavailable';
  }

  return date.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function getTaskSection(
  dateString: string,
): 'Morning' | 'Afternoon' | 'Evening' {
  const date = new Date(dateString);
  const hour = date.getHours();

  if (hour < 12) {
    return 'Morning';
  }

  if (hour < 17) {
    return 'Afternoon';
  }

  return 'Evening';
}

function getTaskStyle(
  task: ApiTask,
): 'red' | 'blue' | 'green' {
  const category =
    task.category?.toLowerCase() || '';

  const title =
    task.title.toLowerCase();

  if (
    category.includes('medicine') ||
    category.includes('medical') ||
    title.includes('medicine') ||
    title.includes('medication')
  ) {
    return 'red';
  }

  if (
    category.includes('walk') ||
    category.includes('exercise') ||
    title.includes('walk') ||
    title.includes('exercise') ||
    title.includes('garden')
  ) {
    return 'green';
  }

  return 'blue';
}

function getTaskIcon(
  task: ApiTask,
): string {
  const category =
    task.category?.toLowerCase() || '';

  const title =
    task.title.toLowerCase();

  if (
    category.includes('medicine') ||
    category.includes('medical') ||
    title.includes('medicine') ||
    title.includes('medication')
  ) {
    return 'medication';
  }

  if (
    category.includes('food') ||
    category.includes('meal') ||
    title.includes('breakfast') ||
    title.includes('lunch') ||
    title.includes('dinner') ||
    title.includes('food')
  ) {
    return 'restaurant';
  }

  if (
    category.includes('walk') ||
    category.includes('exercise') ||
    title.includes('walk') ||
    title.includes('garden')
  ) {
    return 'directions-walk';
  }

  if (
    category.includes('family') ||
    title.includes('family') ||
    title.includes('call')
  ) {
    return 'call';
  }

  if (
    category.includes('game') ||
    title.includes('game')
  ) {
    return 'extension';
  }

  return 'event';
}

function normalizeRepeatType(
  value?: string,
): RepeatType {
  const normalized =
    String(value || 'NONE')
      .trim()
      .toUpperCase();

  if (
    normalized === 'DAILY' ||
    normalized === 'WEEKLY' ||
    normalized === 'MONTHLY'
  ) {
    return normalized;
  }

  return 'NONE';
}

function getRepeatLabel(
  repeatType: RepeatType,
): string {
  switch (repeatType) {
    case 'DAILY':
      return 'Every day';

    case 'WEEKLY':
      return 'Every week';

    case 'MONTHLY':
      return 'Every month';

    case 'NONE':
    default:
      return 'Does not repeat';
  }
}

function convertApiTask(
  task: ApiTask,
): Task {
  return {
    id: task.id,
    title: task.title,
    time: formatTaskTime(
      task.scheduledAt,
    ),
    icon: getTaskIcon(task),
    section: getTaskSection(
      task.scheduledAt,
    ),
    completed: task.completed,
    style: getTaskStyle(task),
    scheduledAt: task.scheduledAt,
    description: task.description,
    category: task.category,
    reminderEnabled:
      Boolean(task.reminderEnabled),
    repeatType:
      normalizeRepeatType(
        task.repeatType,
      ),
  };
}

// ============================================================
// SCREEN
// ============================================================

export default function ScheduleScreen({
  userId,
  onBack,
  onHome,
  onGames,
  onSchedule,
  onMemory,
  onProfile,
  onVoiceAssistant,
}: ScheduleScreenProps) {
  const { width } =
    useWindowDimensions();

  const isMobile =
    width < 768;

  const [tasks, setTasks] =
    useState<Task[]>([]);

  const [scheduledReminderTaskIds, setScheduledReminderTaskIds] =
    useState<Set<string>>(() => new Set());

  const [loading, setLoading] =
    useState(true);

  const [
    updatingTaskId,
    setUpdatingTaskId,
  ] = useState<string | null>(
    null,
  );

  const [
    deletingTaskId,
    setDeletingTaskId,
  ] = useState<string | null>(
    null,
  );

  const [
    showAddModal,
    setShowAddModal,
  ] = useState(false);

  const [
    addingTask,
    setAddingTask,
  ] = useState(false);

  const [title, setTitle] =
    useState('');

  const [
    description,
    setDescription,
  ] = useState('');

  const [category, setCategory] =
    useState('General');

  const [date, setDate] =
    useState('');

  const [time, setTime] =
    useState('');

  const [
    reminderEnabled,
    setReminderEnabled,
  ] = useState(true);

  const [
    repeatType,
    setRepeatType,
  ] = useState<RepeatType>(
    'NONE',
  );

  const refreshScheduledReminderTasks = useCallback(async () => {
    if (Platform.OS === 'web') {
      setScheduledReminderTaskIds(new Set());
      return;
    }
    const { getScheduledTaskReminders } = await import('../../services/notifications');
    const scheduled = await getScheduledTaskReminders();
    setScheduledReminderTaskIds(new Set(
      scheduled
        .map((item) => String(item.notification.data?.taskId ?? ''))
        .filter(Boolean),
    ));
  }, []);

  const showReminderFailure = useCallback((heading: string, error: unknown) => {
    const details = error instanceof Error
      ? error.message
      : 'Android could not confirm that the reminder is active.';
    const code = (error as { code?: string } | null)?.code;
    const buttons: Array<{ text: string; style?: 'default' | 'cancel' | 'destructive'; onPress?: () => void }> = [
      { text: 'OK', style: 'cancel' },
    ];
    if (code === 'exact-alarm-disabled' || code === 'permission-denied' || code === 'channel-blocked') {
      buttons.push({
        text: 'Open settings',
        onPress: () => {
          void import('../../services/notifications')
            .then(({ openReminderSettings }) => openReminderSettings(code))
            .catch(() => Alert.alert('Settings unavailable', 'Open Android Settings and allow SmritiCare notifications or exact alarms.'));
        },
      });
    }
    Alert.alert(heading, details, buttons);
  }, []);

  // ==========================================================
  // SYNC LOCAL NOTIFICATIONS
  // ==========================================================
  const syncLocalNotifications = useCallback(async (
    apiTasks: ApiTask[],
  ) => {
    if (Platform.OS === 'web') {
      setScheduledReminderTaskIds(new Set());
      return;
    }

    try {
      const {
        scheduleTaskReminder,
        cancelTaskRemindersByTaskId,
      } = await import(
        '../../services/notifications'
      );

      for (const task of apiTasks) {
        try {
          await cancelTaskRemindersByTaskId(
            task.id,
          );
        } catch (cancelError) {
          console.warn(
            'COULD NOT CANCEL OLD TASK REMINDER:',
            task.id,
            cancelError,
          );
        }

        if (
          task.completed ||
          !task.reminderEnabled
        ) {
          continue;
        }

        const scheduledAt =
          new Date(task.scheduledAt);

        if (
          Number.isNaN(
            scheduledAt.getTime(),
          ) ||
          scheduledAt.getTime() <= Date.now()
        ) {
          continue;
        }

        try {
          await scheduleTaskReminder(
            task.id,
            task.title,
            task.scheduledAt,
            task.reminderEnabled,
            normalizeRepeatType(
              task.repeatType,
            ),
            task.completed,
          );
        } catch (scheduleError) {
          console.warn(
            'COULD NOT SCHEDULE TASK REMINDER:',
            task.id,
            scheduleError,
          );
        }
      }
      await refreshScheduledReminderTasks();
    } catch (notificationError) {
      console.warn(
        'LOCAL NOTIFICATION SYNC FAILED:',
        notificationError,
      );
    }
  }, [refreshScheduledReminderTasks]);

  // ==========================================================
  // LOAD TASKS
  // ==========================================================

  const loadTasks = useCallback(async (showLoading = true) => {
    try {
      if (showLoading) setLoading(true);
      const targetUserId = userId || 'patient_local';

      // 1. Instant offline load from SQLite
      const local = await getLocalTasks(targetUserId);
      if (local && local.length > 0) {
        // Restore Android reminders from durable local tasks on app launch,
        // even when the API is unavailable. Notification scheduling is local.
        await syncLocalNotifications(local.map((task) => ({
          id: task.id,
          title: task.title,
          scheduledAt: task.scheduledAt,
          completed: task.completed,
          reminderEnabled: task.reminderEnabled,
          repeatType: task.repeatType,
        })) as ApiTask[]);
        const converted = local.map((t) =>
          convertApiTask({
            id: t.id,
            title: t.title,
            description: t.description ?? null,
            category: t.category ?? null,
            scheduledAt: t.scheduledAt,
            completed: t.completed,
            reminderEnabled: t.reminderEnabled,
            repeatType: t.repeatType,
            createdAt: t.createdAt,
            updatedAt: t.updatedAt,
          })
        );
        setTasks(converted);
      }

      // 2. Fetch server updates if online
      const token = await getToken();
      if (token) {
        try {
          const response = await apiFetch(
            `${API_BASE_URL}/api/tasks`,
            {
              method: 'GET',
              headers: {
                Authorization: `Bearer ${token}`,
              },
            },
          );

          const result = await response.json();

          if (response.ok && result.success && Array.isArray(result.tasks)) {
            const apiTasks: ApiTask[] = result.tasks;
            await upsertServerTasks(targetUserId, apiTasks);
            await syncLocalNotifications(apiTasks);

            const refreshedLocal = await getLocalTasks(targetUserId);
            const converted = refreshedLocal.map((t) =>
              convertApiTask({
                id: t.id,
                title: t.title,
                description: t.description ?? null,
                category: t.category ?? null,
                scheduledAt: t.scheduledAt,
                completed: t.completed,
                reminderEnabled: t.reminderEnabled,
                repeatType: t.repeatType,
                createdAt: t.createdAt,
                updatedAt: t.updatedAt,
              })
            );
            setTasks(converted);
          }
        } catch (netErr) {
          console.log('ScheduleScreen: offline or fetch error', netErr);
        }
      }
    } catch (error) {
      console.error('LOAD TASKS ERROR:', error);
    } finally {
      try {
        await refreshScheduledReminderTasks();
      } catch (error) {
        console.warn('COULD NOT READ SCHEDULED REMINDERS:', error);
      }
      if (showLoading) setLoading(false);
    }
  }, [refreshScheduledReminderTasks, syncLocalNotifications, userId]);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  useForegroundRefresh(() => loadTasks(false), 60_000);

  // ==========================================================
  // RENEW REPEATING TASKS AFTER MIDNIGHT
  // ==========================================================

  useEffect(() => {
    let midnightTimeout:
      ReturnType<typeof setTimeout> | null =
      null;

    const scheduleNextRefresh =
      () => {
        const now =
          new Date();

        const nextMidnight =
          new Date(now);

        nextMidnight.setHours(
          24,
          0,
          1,
          0,
        );

        const delay =
          Math.max(
            1000,
            nextMidnight.getTime() -
              now.getTime(),
          );

        midnightTimeout =
          setTimeout(
            async () => {
              await loadTasks();
              scheduleNextRefresh();
            },
            delay,
          );
      };

    scheduleNextRefresh();

    return () => {
      if (
        midnightTimeout
      ) {
        clearTimeout(
          midnightTimeout,
        );
      }
    };
  }, [loadTasks]);

  // ==========================================================
  // RESET FORM
  // ==========================================================

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setCategory('General');
    setDate('');
    setTime('');
    setReminderEnabled(
      true,
    );
    setRepeatType('NONE');
  };

  // ==========================================================
  // OPEN ADD TASK
  // ==========================================================

  const openAddTask = () => {
    resetForm();

    const today =
      new Date();

    const yyyy =
      today.getFullYear();

    const mm =
      String(
        today.getMonth() + 1,
      ).padStart(2, '0');

    const dd =
      String(
        today.getDate(),
      ).padStart(2, '0');

    setDate(
      `${yyyy}-${mm}-${dd}`,
    );

    setTime('09:00');

    setShowAddModal(true);
  };

  // ==========================================================
  // CREATE TASK
  // ==========================================================

  const createTask = async () => {
    if (!title.trim()) {
      Alert.alert(
        'Missing Task',
        'Please enter a task name.',
      );

      return;
    }

    if (!date.trim()) {
      Alert.alert(
        'Missing Date',
        'Please enter a date such as 2026-09-09.',
      );

      return;
    }

    if (!time.trim()) {
      Alert.alert(
        'Missing Time',
        'Please enter a time such as 09:00.',
      );

      return;
    }

    const scheduledAt =
      new Date(
        `${date.trim()}T${time.trim()}:00`,
      );

    if (
      Number.isNaN(
        scheduledAt.getTime(),
      )
    ) {
      Alert.alert(
        'Invalid Date',
        'Please use YYYY-MM-DD for date and HH:MM for time.',
      );

      return;
    }

    if (
      reminderEnabled &&
      scheduledAt.getTime() <=
        Date.now()
    ) {
      Alert.alert(
        'Invalid Reminder Time',
        'Please choose a future time for the reminder.',
      );

      return;
    }

    try {
      setAddingTask(true);
      const targetUserId = userId || 'patient_local';

      const created = await createTaskLocally({
        userId: targetUserId,
        title: title.trim(),
        description: description.trim() || null,
        category: category.trim() || 'General',
        scheduledAt: scheduledAt.toISOString(),
        reminderEnabled,
        repeatType,
      });

      const newTask = convertApiTask({
        id: created.id,
        title: created.title,
        description: created.description ?? null,
        category: created.category ?? null,
        scheduledAt: created.scheduledAt,
        completed: created.completed,
        reminderEnabled: created.reminderEnabled,
        repeatType: created.repeatType,
        createdAt: created.createdAt,
        updatedAt: created.updatedAt,
      });

      setTasks((currentTasks) =>
        [...currentTasks, newTask].sort(
          (a, b) =>
            new Date(a.scheduledAt).getTime() -
            new Date(b.scheduledAt).getTime(),
        ),
      );

      syncManager.triggerSync().catch(() => {});

      let reminderScheduled = false;
      let reminderFailure: unknown = null;
      if (newTask.reminderEnabled && !newTask.completed) {
        if (Platform.OS === 'web') {
          reminderFailure = new Error('Local notification reminders are only available in the mobile app.');
        } else {
          try {
            const { scheduleTaskReminder } = await import('../../services/notifications');
            const notificationId = await scheduleTaskReminder(
              newTask.id,
              newTask.title,
              newTask.scheduledAt,
              newTask.reminderEnabled,
              newTask.repeatType,
              newTask.completed,
            );
            reminderScheduled = Boolean(notificationId);
            if (!reminderScheduled) reminderFailure = new Error('Android did not confirm a scheduled notification.');
          } catch (notificationError) {
            reminderFailure = notificationError;
            console.warn('LOCAL NOTIFICATION COULD NOT BE SCHEDULED:', notificationError);
          }
          await refreshScheduledReminderTasks();
        }
      }

      setShowAddModal(false);
      resetForm();

      if (newTask.reminderEnabled && !newTask.completed && !reminderScheduled) {
        showReminderFailure('Task saved, reminder not scheduled', reminderFailure);
      } else if (newTask.reminderEnabled && reminderScheduled) {
        Alert.alert('Task and reminder saved', newTask.title + ' was added and its reminder is scheduled on this device.');
      } else {
        Alert.alert('Task Added', newTask.title + ' has been added to your schedule.');
      }

    } catch (error) {
      console.error(
        'CREATE TASK ERROR:',
        error,
      );

      Alert.alert(
        'Add Task Error',
        error instanceof
          Error
          ? error.message
          : 'Unable to create task.',
      );
    } finally {
      setAddingTask(false);
    }
  };

  // ==========================================================
  // SEND REMINDER NOW
  // ==========================================================

  const sendReminderNow = async (task: Task) => {
    if (Platform.OS === 'web') {
      showReminderFailure('Reminder unavailable', new Error('Local notifications are only available in the mobile app.'));
      return;
    }

    try {
      const { sendTaskReminderNow } = await import('../../services/notifications');
      await sendTaskReminderNow(task.id, task.title, task.description);
      Alert.alert('Reminder displayed', 'A reminder for "' + task.title + '" was sent to this device.');
    } catch (error) {
      console.error('SEND REMINDER ERROR:', error);
      showReminderFailure('Could not display reminder', error);
    }
  };

  // ==========================================================
  // DELETE TASK
  // ==========================================================

  const deleteTask = async (
    id: string,
  ) => {
    const taskToDelete =
      tasks.find(
        (task) =>
          task.id === id,
      );

    if (!taskToDelete) {
      return;
    }

    const performDelete =
      async () => {
        try {
          setDeletingTaskId(id);
          const targetUserId = userId || 'patient_local';

          await deleteTaskLocally(targetUserId, id);

          setTasks(
            (currentTasks) =>
              currentTasks.filter(
                (task) =>
                  task.id !== id,
              ),
          );

          syncManager.triggerSync().catch(() => {});

          if (
            Platform.OS !== 'web' &&
            true
          ) {
            try {
              const {
                cancelTaskRemindersByTaskId,
              } = await import(
                '../../services/notifications'
              );

              await cancelTaskRemindersByTaskId(
                id,
              );
              await refreshScheduledReminderTasks();
            } catch (notificationError) {
              console.warn(
                'COULD NOT CANCEL DELETED TASK REMINDER:',
                notificationError,
              );
            }
          }

          Alert.alert(
            'Task Deleted',
            `${taskToDelete.title} has been removed from your schedule.`,
          );
        } catch (error) {
          console.error(
            'DELETE TASK ERROR:',
            error,
          );

          Alert.alert(
            'Delete Task Error',
            error instanceof
              Error
              ? error.message
              : 'Unable to delete task.',
          );
        } finally {
          setDeletingTaskId(
            null,
          );
        }
      };

    if (typeof globalThis !== 'undefined') {
      Alert.alert(
        'Delete Task',
        `Are you sure you want to delete "${taskToDelete.title}"?`,
        [
          {
            text: 'Cancel',
            style: 'cancel',
          },
          {
            text: 'Delete',
            style: 'destructive',
            onPress:
              performDelete,
          },
        ],
      );
    } else {
      await performDelete();
    }
  };

  // ==========================================================
  // COMPLETE TASK
  // ==========================================================

  const toggleTask =
    async (id: string) => {
      const currentTask =
        tasks.find(
          (task) =>
            task.id === id,
        );

      if (!currentTask) {
        return;
      }

      try {
        setUpdatingTaskId(
          id,
        );

        const targetUserId = userId || 'patient_local';
        const nextCompleted = !currentTask.completed;

        await toggleTaskCompletionLocally(targetUserId, id, nextCompleted);

        setTasks(
          (currentTasks) =>
            currentTasks.map(
              (task) =>
                task.id === id
                  ? {
                      ...task,
                      completed:
                        nextCompleted,
                    }
                  : task,
            ),
        );

        syncManager.triggerSync().catch(() => {});

        if (
          Platform.OS !== 'web' &&
          true
        ) {
          try {
            const {
              scheduleTaskReminder,
              cancelTaskRemindersByTaskId,
            } = await import(
              '../../services/notifications'
            );

            await cancelTaskRemindersByTaskId(
              id,
            );

            // Only schedule again when the task has been
            // uncompleted and its reminder is still enabled.
            if (
              !nextCompleted &&
              currentTask.reminderEnabled
            ) {
              const notificationId =
                await scheduleTaskReminder(
                  currentTask.id,
                  currentTask.title,
                  currentTask.scheduledAt,
                  currentTask.reminderEnabled,
                  currentTask.repeatType,
                  false,
                );

              if (!notificationId) {
                console.warn(
                  'TASK REMINDER COULD NOT BE RESCHEDULED:',
                  id,
                );
              }
            }
            await refreshScheduledReminderTasks();
          } catch (notificationError) {
            console.warn(
              'TASK NOTIFICATION UPDATE FAILED:',
              notificationError,
            );
          }
        }
      } catch (error) {
        console.error(
          'COMPLETE TASK ERROR:',
          error,
        );

        Alert.alert(
          'Task Error',
          error instanceof
            Error
            ? error.message
            : currentTask.completed
            ? 'Unable to mark task as not completed.'
            : 'Unable to update task.',
        );
      } finally {
        setUpdatingTaskId(
          null,
        );
      }
    };

  // ==========================================================
  // TASK CARD
  // ==========================================================

  const renderTask = (
    task: Task,
  ) => {
    const isUpdating =
      updatingTaskId ===
      task.id;

    const iconBackground =
      task.style === 'red'
        ? COLORS.errorContainer
        : task.style === 'blue'
        ? COLORS.secondaryContainer
        : COLORS.primaryContainer;

    const iconColor =
      task.style === 'red'
        ? COLORS.onErrorContainer
        : task.style === 'blue'
        ? COLORS.onSecondaryContainer
        : COLORS.onPrimaryContainer;

    return (
      <View
        key={task.id}
        style={[
          styles.taskCard,
          task.completed &&
            styles.completedTaskCard,
        ]}
      >
        {task.style ===
          'red' && (
          <View
            style={
              styles.redStripe
            }
          />
        )}

        {task.style ===
          'blue' && (
          <View
            style={
              styles.blueStripe
            }
          />
        )}

        {task.style ===
          'green' && (
          <View
            style={
              styles.greenStripe
            }
          />
        )}

        <View
          style={[
            styles.taskContent,
            isMobile &&
              styles.taskContentMobile,
          ]}
        >
          <View
            style={[
              styles.taskInfo,
              isMobile && styles.taskInfoMobile,
            ]}
          >
            <View
              style={[
                styles.taskIcon,
                {
                  backgroundColor:
                    iconBackground,
                },
              ]}
            >
              <MaterialIcons
                name={task.icon}
                size={28}
                color={
                  iconColor
                }
              />
            </View>

            <View
              style={
                styles.taskText
              }
            >
              <Text
                style={[
                  styles.taskTitle,
                  task.completed &&
                    styles.completedTaskTitle,
                ]}
              >
                {task.title}
              </Text>

              <Text
                style={
                  styles.taskTime
                }
              >
                {task.time}
              </Text>

              {task.category && (
                <Text
                  style={
                    styles.taskCategory
                  }
                >
                  {task.category}
                </Text>
              )}

              {task.description && (
                <Text
                  style={
                    styles.taskDescription
                  }
                  numberOfLines={2}
                >
                  {task.description}
                </Text>
              )}

              <View
                style={
                  styles.taskMetaRow
                }
              >
                {task.reminderEnabled ? (
                  <View
                    style={[
                      styles.metaBadge,
                      scheduledReminderTaskIds.has(task.id)
                        ? styles.reminderScheduledBadge
                        : styles.reminderUnscheduledBadge,
                    ]}
                  >
                    <MaterialIcons
                      name={scheduledReminderTaskIds.has(task.id) ? "notifications-active" : "notifications-off"}
                      size={15}
                      color={scheduledReminderTaskIds.has(task.id) ? COLORS.primary : COLORS.secondary}
                    />
                    <Text
                      style={[
                        styles.metaBadgeText,
                        !scheduledReminderTaskIds.has(task.id) && styles.reminderUnscheduledText,
                      ]}
                    >
                      {scheduledReminderTaskIds.has(task.id) ? 'Reminder scheduled' : 'Reminder not scheduled'}
                    </Text>
                  </View>
                ) : (
                  <View
                    style={[
                      styles.metaBadge,
                      styles.metaBadgeOff,
                    ]}
                  >
                    <MaterialIcons
                      name="notifications-off"
                      size={15}
                      color={
                        COLORS.outline
                      }
                    />

                    <Text
                      style={[
                        styles.metaBadgeText,
                        styles.metaBadgeTextOff,
                      ]}
                    >
                      Reminder off
                    </Text>
                  </View>
                )}

                {task.repeatType !==
                  'NONE' && (
                  <View
                    style={[
                      styles.metaBadge,
                      styles.repeatBadge,
                    ]}
                  >
                    <MaterialIcons
                      name="repeat"
                      size={15}
                      color={
                        COLORS.secondary
                      }
                    />

                    <Text
                      style={[
                        styles.metaBadgeText,
                        styles.repeatBadgeText,
                      ]}
                    >
                      {getRepeatLabel(
                        task.repeatType,
                      )}
                    </Text>
                  </View>
                )}
              </View>
            </View>
          </View>

          <View
            style={[
              styles.taskActions,
              isMobile &&
                styles.taskActionsMobile,
            ]}
          >
            <Pressable
              style={({ pressed }) => [
                styles.reminderButton,
                pressed &&
                  styles.reminderButtonPressed,
                isMobile &&
                  styles.reminderButtonMobile,
              ]}
              onPress={() =>
                sendReminderNow(
                  task,
                )
              }
              disabled={
                isUpdating ||
                deletingTaskId === task.id
              }
              accessibilityRole="button"
              accessibilityLabel={`Remind me about ${task.title}`}
            >
              <MaterialIcons
                name="notifications-active"
                size={21}
                color={
                  COLORS.secondary
                }
              />

              {!isMobile && (
                <Text style={styles.reminderButtonText}>
                  Remind
                </Text>
              )}
            </Pressable>

            <Pressable
              style={({ pressed }) => [
                styles.checkButton,
                task.completed &&
                  styles.completedCheckButton,
                pressed &&
                  styles.checkPressed,
                isMobile &&
                  styles.checkButtonMobile,
              ]}
              onPress={() =>
                toggleTask(
                  task.id,
                )
              }
              disabled={
                isUpdating ||
                deletingTaskId === task.id
              }
              accessibilityRole="button"
              accessibilityLabel={
                task.completed
                  ? `Mark ${task.title} as not completed`
                  : `Mark ${task.title} as complete`
              }
            >
              {isUpdating ? (
                <ActivityIndicator
                  size="small"
                  color={
                    COLORS.primary
                  }
                />
              ) : task.completed ? (
                <MaterialIcons
                  name="check"
                  size={25}
                  color={
                    COLORS.onPrimaryContainer
                  }
                />
              ) : (
                <MaterialIcons
                  name="check"
                  size={24}
                  color={
                    COLORS.outline
                  }
                />
              )}
            </Pressable>

            <Pressable
              style={({ pressed }) => [
                styles.deleteButton,
                pressed &&
                  styles.deleteButtonPressed,
                isMobile &&
                  styles.deleteButtonMobile,
              ]}
              onPress={() =>
                deleteTask(
                  task.id,
                )
              }
              disabled={
                isUpdating ||
                deletingTaskId === task.id
              }
              accessibilityRole="button"
              accessibilityLabel={`Delete ${task.title}`}
            >
              {deletingTaskId ===
              task.id ? (
                <ActivityIndicator
                  size="small"
                  color={
                    COLORS.error
                  }
                />
              ) : (
                <MaterialIcons
                  name="delete-outline"
                  size={24}
                  color={
                    COLORS.error
                  }
                />
              )}
            </Pressable>
          </View>
        </View>
      </View>
    );
  };

  // ==========================================================
  // SECTION
  // ==========================================================

  const renderSection = (
    sectionName:
      | 'Morning'
      | 'Afternoon'
      | 'Evening',
  ) => {
    const sectionTasks =
      tasks.filter(
        (task) =>
          task.section ===
          sectionName,
      );

    return (
      <View
        style={styles.section}
        key={sectionName}
      >
        <Text
          style={
            styles.sectionTitle
          }
        >
          {sectionName}
        </Text>

        <View
          style={
            styles.sectionDivider
          }
        />

        {sectionTasks.length >
        0 ? (
          <View
            style={
              styles.tasksContainer
            }
          >
            {sectionTasks.map(
              renderTask,
            )}
          </View>
        ) : (
          <View
            style={
              styles.emptySection
            }
          >
            <MaterialIcons
              name="event-busy"
              size={23}
              color={
                COLORS.outline
              }
            />

            <Text
              style={
                styles.emptySectionText
              }
            >
              No activities planned
            </Text>
          </View>
        )}
      </View>
    );
  };

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <SafeAreaView
      style={styles.safeArea}
      edges={['top', 'left', 'right', 'bottom']}
    >
      <View
        style={styles.container}
      >
        {/* ====================================================
            HEADER
        ==================================================== */}

        <View
          style={styles.header}
        >
          <View
            style={
              styles.headerLeft
            }
          >
            {onBack && (
              <Pressable
                style={
                  styles.backButton
                }
                onPress={onBack}
                accessibilityRole="button"
                accessibilityLabel="Go back"
              >
                <Ionicons
                  name="arrow-back"
                  size={27}
                  color={
                    COLORS.primary
                  }
                />
              </Pressable>
            )}

            <View>
              <Text
                style={
                  styles.headerBrand
                }
              >
                SmritiCare
              </Text>

              <Text
                style={
                  styles.headerSmallText
                }
              >
                Your daily care companion
              </Text>
            </View>
          </View>

          <Pressable
            style={
              styles.headerRefresh
            }
            onPress={() => void loadTasks()}
            accessibilityRole="button"
            accessibilityLabel="Refresh schedule"
          >
            <MaterialIcons
              name="refresh"
              size={25}
              color={
                COLORS.primary
              }
            />
          </Pressable>
        </View>

        {/* ====================================================
            SCROLL CONTENT
        ==================================================== */}

        <ScrollView
          style={
            styles.scrollView
          }
          contentContainerStyle={[
            styles.content,
            isMobile &&
              styles.contentMobile,
          ]}
          showsVerticalScrollIndicator={
            false
          }
        >
          {/* PAGE TITLE */}

          <View
            style={
              styles.pageHeader
            }
          >
            <Text
              style={
                styles.pageTitle
              }
            >
              My Schedule
            </Text>

            <Text
              style={
                styles.pageSubtitle
              }
            >
              Here are the activities
              planned for you.
            </Text>
          </View>

          {/* TODAY SUMMARY */}

          <View
            style={
              styles.summaryCard
            }
          >
            <View
              style={
                styles.summaryIcon
              }
            >
              <MaterialIcons
                name="today"
                size={28}
                color={
                  COLORS.primary
                }
              />
            </View>

            <View
              style={
                styles.summaryText
              }
            >
              <Text
                style={
                  styles.summaryTitle
                }
              >
                Today's activities
              </Text>

              <Text
                style={
                  styles.summaryDescription
                }
              >
                {tasks.length ===
                0
                  ? 'No activities added yet.'
                  : `${tasks.length} ${
                      tasks.length ===
                      1
                        ? 'activity'
                        : 'activities'
                    } in your schedule.`}
              </Text>
            </View>
          </View>

          {/* LOADING */}

          {loading ? (
            <View
              style={
                styles.loadingContainer
              }
            >
              <ActivityIndicator
                size="large"
                color={
                  COLORS.primary
                }
              />

              <Text
                style={
                  styles.loadingText
                }
              >
                Loading your schedule...
              </Text>
            </View>
          ) : (
            <>
              {renderSection(
                'Morning',
              )}

              {renderSection(
                'Afternoon',
              )}

              {renderSection(
                'Evening',
              )}
            </>
          )}

          {/* ADD TASK */}

          <Pressable
            style={({ pressed }) => [
              styles.addTaskButton,
              pressed &&
                styles.addTaskPressed,
            ]}
            onPress={
              openAddTask
            }
            accessibilityRole="button"
            accessibilityLabel="Add a new task"
          >
            <MaterialIcons
              name="add"
              size={27}
              color={
                COLORS.onPrimary
              }
            />

            <Text
              style={
                styles.addTaskText
              }
            >
              Add Task
            </Text>
          </Pressable>

          <View
            style={
              styles.bottomSpace
            }
          />
        </ScrollView>

        {/* ====================================================
            BOTTOM NAVIGATION
        ==================================================== */}

        <PatientBottomNav
          activeTab="schedule"
          onHome={onHome}
          onGames={onGames}
          onSchedule={onSchedule}
          onMemory={onMemory}
          onProfile={onProfile}
        />

        {/* ====================================================
            QUICK ASSIST
        ==================================================== */}

        <QuickAssist
          bottomOffset={84}
          onVoiceAssistant={
            onVoiceAssistant
          }
        />

        {/* ====================================================
            ADD TASK MODAL
        ==================================================== */}

        <Modal
          visible={
            showAddModal
          }
          transparent
          animationType="slide"
          onRequestClose={() => {
            if (
              !addingTask
            ) {
              setShowAddModal(
                false,
              );
            }
          }}
        >
          <View
            style={
              styles.modalOverlay
            }
          >
            <View
              style={[
                styles.modalCard,
                isMobile &&
                  styles.modalCardMobile,
              ]}
            >
              {/* MODAL HEADER */}

              <View
                style={
                  styles.modalHeader
                }
              >
                <View
                  style={
                    styles.modalTitleContainer
                  }
                >
                  <Text
                    style={
                      styles.modalTitle
                    }
                  >
                    Add New Task
                  </Text>

                  <Text
                    style={
                      styles.modalSubtitle
                    }
                  >
                    Add an activity to your
                    daily schedule.
                  </Text>
                </View>

                <Pressable
                  onPress={() => {
                    if (
                      !addingTask
                    ) {
                      setShowAddModal(
                        false,
                      );
                    }
                  }}
                  style={
                    styles.modalCloseButton
                  }
                  disabled={
                    addingTask
                  }
                >
                  <MaterialIcons
                    name="close"
                    size={27}
                    color={
                      COLORS.onSurfaceVariant
                    }
                  />
                </Pressable>
              </View>

              {/* MODAL FORM */}

              <ScrollView
                showsVerticalScrollIndicator={
                  false
                }
                keyboardShouldPersistTaps="handled"
              >
                {/* TASK NAME */}

                <Text
                  style={
                    styles.inputLabel
                  }
                >
                  Task name
                </Text>

                <TextInput
                  value={
                    title
                  }
                  onChangeText={
                    setTitle
                  }
                  placeholder="e.g. Take medicine"
                  placeholderTextColor="#7A858A"
                  style={
                    styles.input
                  }
                  editable={
                    !addingTask
                  }
                />

                {/* DESCRIPTION */}

                <Text
                  style={
                    styles.inputLabel
                  }
                >
                  Description
                </Text>

                <TextInput
                  value={
                    description
                  }
                  onChangeText={
                    setDescription
                  }
                  placeholder="Optional details"
                  placeholderTextColor="#7A858A"
                  style={[
                    styles.input,
                    styles.multilineInput,
                  ]}
                  multiline
                  editable={
                    !addingTask
                  }
                />

                {/* CATEGORY */}

                <Text
                  style={
                    styles.inputLabel
                  }
                >
                  Category
                </Text>

                <View
                  style={
                    styles.categoryRow
                  }
                >
                  {[
                    'General',
                    'Medicine',
                    'Food',
                    'Exercise',
                    'Family',
                    'Game',
                  ].map(
                    (item) => (
                      <Pressable
                        key={item}
                        onPress={() =>
                          setCategory(
                            item,
                          )
                        }
                        disabled={
                          addingTask
                        }
                        style={[
                          styles.categoryButton,
                          category ===
                            item &&
                            styles.categoryButtonActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.categoryButtonText,
                            category ===
                              item &&
                              styles.categoryButtonTextActive,
                          ]}
                        >
                          {item}
                        </Text>
                      </Pressable>
                    ),
                  )}
                </View>

                {/* DATE */}

                <Text
                  style={
                    styles.inputLabel
                  }
                >
                  Date
                </Text>

                <TextInput
                  value={date}
                  onChangeText={
                    setDate
                  }
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor="#7A858A"
                  style={
                    styles.input
                  }
                  autoCapitalize="none"
                  editable={
                    !addingTask
                  }
                />

                {/* TIME */}

                <Text
                  style={
                    styles.inputLabel
                  }
                >
                  Time
                </Text>

                <TextInput
                  value={time}
                  onChangeText={
                    setTime
                  }
                  placeholder="HH:MM"
                  placeholderTextColor="#7A858A"
                  style={
                    styles.input
                  }
                  autoCapitalize="none"
                  editable={
                    !addingTask
                  }
                />

                {/* ==================================================
                    REPEAT
                ================================================== */}

                <Text
                  style={
                    styles.inputLabel
                  }
                >
                  Repeat
                </Text>

                <View
                  style={
                    styles.repeatOptions
                  }
                >
                  {[
                    {
                      value:
                        'NONE' as RepeatType,
                      label:
                        'Does not repeat',
                      icon:
                        'event',
                    },
                    {
                      value:
                        'DAILY' as RepeatType,
                      label:
                        'Every day',
                      icon:
                        'today',
                    },
                    {
                      value:
                        'WEEKLY' as RepeatType,
                      label:
                        'Every week',
                      icon:
                        'date-range',
                    },
                    {
                      value:
                        'MONTHLY' as RepeatType,
                      label:
                        'Every month',
                      icon:
                        'calendar-month',
                    },
                  ].map(
                    (option) => {
                      const selected =
                        repeatType ===
                        option.value;

                      return (
                        <Pressable
                          key={
                            option.value
                          }
                          onPress={() =>
                            setRepeatType(
                              option.value,
                            )
                          }
                          disabled={
                            addingTask
                          }
                          style={[
                            styles.repeatOption,
                            selected &&
                              styles.repeatOptionActive,
                          ]}
                        >
                          <View
                            style={[
                              styles.repeatRadio,
                              selected &&
                                styles.repeatRadioActive,
                            ]}
                          >
                            {selected && (
                              <View
                                style={
                                  styles.repeatRadioDot
                                }
                              />
                            )}
                          </View>

                          <MaterialIcons
                            name={
                              option.icon as string
                            }
                            size={21}
                            color={
                              selected
                                ? COLORS.primary
                                : COLORS.onSurfaceVariant
                            }
                          />

                          <Text
                            style={[
                              styles.repeatOptionText,
                              selected &&
                                styles.repeatOptionTextActive,
                            ]}
                          >
                            {
                              option.label
                            }
                          </Text>
                        </Pressable>
                      );
                    },
                  )}
                </View>

                {/* REMINDER */}

                <View
                  style={
                    styles.reminderRow
                  }
                >
                  <View
                    style={
                      styles.reminderTextContainer
                    }
                  >
                    <Text
                      style={
                        styles.reminderTitle
                      }
                    >
                      Reminder
                    </Text>

                    <Text
                      style={
                        styles.reminderSubtitle
                      }
                    >
                      Enable a reminder for
                      this activity.
                    </Text>
                  </View>

                  <Switch
                    value={
                      reminderEnabled
                    }
                    onValueChange={
                      setReminderEnabled
                    }
                    disabled={
                      addingTask
                    }
                    trackColor={{
                      false:
                        COLORS.surfaceVariant,
                      true:
                        COLORS.primaryContainer,
                    }}
                    thumbColor={
                      COLORS.onPrimary
                    }
                  />
                </View>

                {/* SAVE */}

                <Pressable
                  onPress={
                    createTask
                  }
                  disabled={
                    addingTask
                  }
                  style={({ pressed }) => [
                    styles.saveTaskButton,
                    pressed &&
                      !addingTask &&
                      styles.addTaskPressed,
                    addingTask &&
                      styles.disabledButton,
                  ]}
                >
                  {addingTask ? (
                    <ActivityIndicator
                      size="small"
                      color={
                        COLORS.onPrimary
                      }
                    />
                  ) : (
                    <MaterialIcons
                      name="save"
                      size={24}
                      color={
                        COLORS.onPrimary
                      }
                    />
                  )}

                  <Text
                    style={
                      styles.saveTaskText
                    }
                  >
                    {addingTask
                      ? 'Saving...'
                      : 'Save Task'}
                  </Text>
                </Pressable>

                <View
                  style={
                    styles.modalBottomSpace
                  }
                />
              </ScrollView>
            </View>
          </View>
        </Modal>
      </View>
    </SafeAreaView>
  );
}

// ============================================================
// STYLES
// ============================================================

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor:
      COLORS.background,
  },

  container: {
    flex: 1,
    backgroundColor:
      COLORS.background,
  },

  scrollView: {
    flex: 1,
  },

  content: {
    width: '100%',
    maxWidth: 1000,
    alignSelf: 'center',
    paddingHorizontal: 28,
    paddingTop: 26,
    paddingBottom: 20,
  },

  contentMobile: {
    paddingHorizontal: 16,
    paddingTop: 20,
  },

  // ==========================================================
  // HEADER
  // ==========================================================

  header: {
    minHeight: 76,
    width: '100%',
    paddingHorizontal: 20,
    paddingVertical: 10,
    backgroundColor:
      COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor:
      COLORS.outlineVariant,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },

  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },

  headerBrand: {
    fontSize: 20,
    lineHeight: 25,
    fontWeight: '800',
    color: COLORS.primary,
  },

  headerSmallText: {
    marginTop: 2,
    fontSize: 12,
    color: COLORS.outline,
  },

  headerRefresh: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor:
      COLORS.surfaceLow,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // ==========================================================
  // PAGE HEADER
  // ==========================================================

  pageHeader: {
    marginBottom: 20,
  },

  pageTitle: {
    fontSize: 30,
    lineHeight: 38,
    fontWeight: '800',
    color: COLORS.primary,
  },

  pageSubtitle: {
    marginTop: 5,
    fontSize: 16,
    lineHeight: 23,
    color: COLORS.onSurfaceVariant,
  },

  // ==========================================================
  // SUMMARY
  // ==========================================================

  summaryCard: {
    minHeight: 82,
    backgroundColor:
      COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor:
      COLORS.outlineVariant,
    padding: 15,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 28,
  },

  summaryIcon: {
    width: 54,
    height: 54,
    borderRadius: 16,
    backgroundColor:
      '#E7EFE3',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 13,
  },

  summaryText: {
    flex: 1,
  },

  summaryTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.onSurface,
  },

  summaryDescription: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.onSurfaceVariant,
    marginTop: 3,
  },

  // ==========================================================
  // SECTIONS
  // ==========================================================

  section: {
    marginBottom: 28,
  },

  sectionTitle: {
    fontSize: 21,
    lineHeight: 27,
    fontWeight: '800',
    color: COLORS.secondary,
    marginBottom: 8,
  },

  sectionDivider: {
    width: '100%',
    height: 2,
    backgroundColor:
      COLORS.surfaceVariant,
    marginBottom: 14,
  },

  tasksContainer: {
    gap: 12,
  },

  emptySection: {
    minHeight: 65,
    backgroundColor:
      COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor:
      COLORS.outlineVariant,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },

  emptySectionText: {
    fontSize: 15,
    color: COLORS.outline,
  },

  // ==========================================================
  // TASK CARD
  // ==========================================================

  taskCard: {
    width: '100%',
    minHeight: 92,
    backgroundColor:
      COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor:
      COLORS.outlineVariant,
    overflow: 'hidden',
  },

  completedTaskCard: {
    opacity: 0.75,
  },

  redStripe: {
    width: '100%',
    height: 4,
    backgroundColor:
      COLORS.error,
  },

  blueStripe: {
    width: '100%',
    height: 4,
    backgroundColor:
      COLORS.secondary,
  },

  greenStripe: {
    width: '100%',
    height: 4,
    backgroundColor:
      COLORS.primaryFixed,
  },

  taskContent: {
    minHeight: 88,
    padding: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  taskContentMobile: {
    padding: 14,
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 12,
  },

  taskInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 0,
  },

  taskInfoMobile: {
    width: '100%',
    flex: 0,
    alignItems: 'flex-start',
  },

  taskIcon: {
    width: 52,
    height: 52,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 13,
  },

  taskText: {
    flex: 1,
    minWidth: 0,
    flexShrink: 1,
  },

  taskTitle: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '800',
    color: COLORS.onSurface,
    flexShrink: 1,
  },

  completedTaskTitle: {
    textDecorationLine:
      'line-through',
  },

  taskTime: {
    marginTop: 2,
    fontSize: 16,
    lineHeight: 22,
    color: COLORS.onSurfaceVariant,
  },

  taskCategory: {
    marginTop: 2,
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.secondary,
  },

  taskDescription: {
    marginTop: 3,
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.outline,
  },

  taskMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 7,
  },

  metaBadge: {
    minHeight: 27,
    paddingHorizontal: 8,
    borderRadius: 14,
    backgroundColor:
      '#E7EFE3',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },

  metaBadgeOff: {
    backgroundColor:
      COLORS.surfaceLow,
  },

  reminderScheduledBadge: {
    backgroundColor: '#E7EFE3',
  },

  reminderUnscheduledBadge: {
    backgroundColor: '#FFF0E5',
  },

  reminderUnscheduledText: {
    color: COLORS.secondary,
  },

  metaBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.primary,
  },

  metaBadgeTextOff: {
    color: COLORS.outline,
  },

  repeatBadge: {
    backgroundColor:
      '#F1E5D9',
  },

  repeatBadgeText: {
    color: COLORS.secondary,
  },

  reminderButton: {
    minWidth: 82,
    height: 44,
    paddingHorizontal: 10,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: COLORS.secondary,
    backgroundColor: '#F1E5D9',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },

  reminderButtonMobile: {
    minWidth: 44,
    width: 44,
    paddingHorizontal: 0,
  },

  reminderButtonText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.secondary,
  },

  reminderButtonPressed: {
    transform: [
      {
        scale: 0.94,
      },
    ],
    opacity: 0.75,
  },

  taskActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginLeft: 12,
  },

  taskActionsMobile: {
    marginLeft: 0,
    alignSelf: 'stretch',
    justifyContent: 'flex-end',
  },

  deleteButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: COLORS.error,
    backgroundColor: COLORS.errorContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },

  deleteButtonMobile: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },

  deleteButtonPressed: {
    transform: [
      {
        scale: 0.94,
      },
    ],
    opacity: 0.75,
  },

  checkButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: COLORS.outline,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 12,
  },

  checkButtonMobile: {
    width: 46,
    height: 46,
  },

  completedCheckButton: {
    backgroundColor:
      COLORS.primaryContainer,
    borderColor:
      COLORS.primaryContainer,
  },

  checkPressed: {
    transform: [
      {
        scale: 0.94,
      },
    ],
  },

  // ==========================================================
  // LOADING
  // ==========================================================

  loadingContainer: {
    minHeight: 230,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },

  loadingText: {
    fontSize: 16,
    color: COLORS.onSurfaceVariant,
  },

  // ==========================================================
  // ADD TASK
  // ==========================================================

  addTaskButton: {
    width: '100%',
    minHeight: 58,
    borderRadius: 14,
    backgroundColor:
      COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },

  addTaskPressed: {
    backgroundColor:
      COLORS.primaryContainer,
    transform: [
      {
        scale: 0.98,
      },
    ],
  },

  addTaskText: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.onPrimary,
  },

  bottomSpace: {
    height: PATIENT_BOTTOM_CONTENT_CLEARANCE,
  },

  // ==========================================================
  // BOTTOM NAVIGATION
  // ==========================================================

  bottomNav: {
    height: 74,
    width: '100%',
    backgroundColor:
      COLORS.surface,
    borderTopWidth: 1,
    borderTopColor:
      COLORS.outlineVariant,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 5,
    paddingVertical: 6,
  },

  navButton: {
    flex: 1,
    minHeight: 58,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },

  navButtonActive: {
    backgroundColor:
      '#E7EFE3',
  },

  navPressed: {
    opacity: 0.65,
  },

  navIcon: {
    fontSize: 21,
    lineHeight: 25,
    color: COLORS.outline,
  },

  navIconActive: {
    color: COLORS.primary,
  },

  navLabel: {
    marginTop: 2,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '600',
    color: COLORS.outline,
  },

  navLabelActive: {
    color: COLORS.primary,
    fontWeight: '800',
  },

  // ==========================================================
  // MODAL
  // ==========================================================

  modalOverlay: {
    flex: 1,
    backgroundColor:
      'rgba(35, 39, 30, 0.42)',
    justifyContent: 'flex-end',
  },

  modalCard: {
    width: '100%',
    maxWidth: 700,
    maxHeight: '90%',
    alignSelf: 'center',
    backgroundColor:
      COLORS.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 24,
    paddingTop: 20,
  },

  modalCardMobile: {
    maxHeight: '92%',
    paddingHorizontal: 18,
  },

  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 14,
  },

  modalTitleContainer: {
    flex: 1,
    paddingRight: 12,
  },

  modalTitle: {
    fontSize: 25,
    lineHeight: 31,
    fontWeight: '800',
    color: COLORS.primary,
  },

  modalSubtitle: {
    marginTop: 4,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.onSurfaceVariant,
  },

  modalCloseButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor:
      COLORS.surfaceLow,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // ==========================================================
  // FORM
  // ==========================================================

  inputLabel: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '800',
    color: COLORS.onSurface,
    marginTop: 13,
    marginBottom: 7,
  },

  input: {
    width: '100%',
    minHeight: 52,
    borderWidth: 1.5,
    borderColor:
      COLORS.outlineVariant,
    borderRadius: 13,
    backgroundColor:
      COLORS.surface,
    paddingHorizontal: 15,
    fontSize: 16,
    color: COLORS.onSurface,
  },

  multilineInput: {
    minHeight: 85,
    paddingTop: 13,
    paddingBottom: 13,
    textAlignVertical: 'top',
  },

  categoryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },

  categoryButton: {
    minHeight: 43,
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor:
      COLORS.outlineVariant,
    backgroundColor:
      COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },

  categoryButtonActive: {
    backgroundColor:
      COLORS.primaryContainer,
    borderColor:
      COLORS.primaryContainer,
  },

  categoryButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.onSurfaceVariant,
  },

  categoryButtonTextActive: {
    color: COLORS.onPrimaryContainer,
  },

  // ==========================================================
  // REPEAT
  // ==========================================================

  repeatOptions: {
    gap: 8,
  },

  repeatOption: {
    minHeight: 50,
    paddingHorizontal: 13,
    borderRadius: 13,
    borderWidth: 1.5,
    borderColor:
      COLORS.outlineVariant,
    backgroundColor:
      COLORS.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },

  repeatOptionActive: {
    backgroundColor:
      '#E7EFE3',
    borderColor:
      COLORS.primary,
  },

  repeatRadio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor:
      COLORS.outline,
    alignItems: 'center',
    justifyContent: 'center',
  },

  repeatRadioActive: {
    borderColor:
      COLORS.primary,
  },

  repeatRadioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor:
      COLORS.primary,
  },

  repeatOptionText: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.onSurfaceVariant,
  },

  repeatOptionTextActive: {
    color: COLORS.primary,
    fontWeight: '800',
  },

  // ==========================================================
  // REMINDER
  // ==========================================================

  reminderRow: {
    minHeight: 70,
    marginTop: 20,
    paddingHorizontal: 15,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor:
      COLORS.surfaceLow,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  reminderTextContainer: {
    flex: 1,
    paddingRight: 12,
  },

  reminderTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.onSurface,
  },

  reminderSubtitle: {
    marginTop: 3,
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.onSurfaceVariant,
  },

  // ==========================================================
  // SAVE TASK
  // ==========================================================

  saveTaskButton: {
    width: '100%',
    minHeight: 58,
    borderRadius: 13,
    backgroundColor:
      COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 22,
  },

  saveTaskText: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.onPrimary,
  },

  disabledButton: {
    opacity: 0.65,
  },

  modalBottomSpace: {
    height: 30,
  },
});
