import notifee, {
  AndroidImportance,
  AndroidNotificationSetting,
  RepeatFrequency,
  TriggerType,
} from "@notifee/react-native";
import { Platform } from "react-native";

export type ReminderRepeatType = "NONE" | "DAILY" | "WEEKLY" | "MONTHLY";
export type ReminderNotificationErrorCode =
  | "permission-denied"
  | "channel-blocked"
  | "exact-alarm-disabled"
  | "invalid-time"
  | "unsupported"
  | "schedule-failed"
  | "display-failed";

export class ReminderNotificationError extends Error {
  constructor(public readonly code: ReminderNotificationErrorCode, message: string) {
    super(message);
    this.name = "ReminderNotificationError";
  }
}

async function prepareNotificationChannel(): Promise<string> {
  const settings = await notifee.requestPermission();
  if (settings.authorizationStatus < 1) {
    throw new ReminderNotificationError(
      "permission-denied",
      "Notifications are turned off for SmritiCare. Enable them in app settings to receive reminders.",
    );
  }

  const id = await notifee.createChannel({
    id: "task-reminders",
    name: "Task Reminders",
    description: "Reminders for scheduled SmritiCare activities.",
    importance: AndroidImportance.HIGH,
    vibration: true,
    vibrationPattern: [0, 250, 250, 250],
  });
  const channel = await notifee.getChannel(id);
  if (channel?.blocked) {
    throw new ReminderNotificationError(
      "channel-blocked",
      "The Task Reminders notification channel is blocked. Enable it in SmritiCare notification settings.",
    );
  }
  return id;
}

async function ensureExactAlarmPermission(): Promise<void> {
  if (Platform.OS !== "android") return;
  const settings = await notifee.getNotificationSettings();
  if (settings.android?.alarm === AndroidNotificationSetting.DISABLED) {
    throw new ReminderNotificationError(
      "exact-alarm-disabled",
      "Exact alarm access is off. Enable it so Android can deliver reminders at their scheduled time.",
    );
  }
}

export async function openReminderSettings(code: ReminderNotificationErrorCode): Promise<void> {
  if (code === "exact-alarm-disabled" && Platform.OS === "android") {
    await notifee.openAlarmPermissionSettings();
    return;
  }
  await notifee.openNotificationSettings();
}

export async function sendTaskReminderNow(
  taskId: string,
  title: string,
  description?: string | null,
): Promise<string> {
  if (Platform.OS === "web") {
    throw new ReminderNotificationError("unsupported", "Local notifications are only available in the mobile app.");
  }

  try {
    const notificationChannelId = await prepareNotificationChannel();
    return await notifee.displayNotification({
      title: "SmritiCare Reminder",
      body: description?.trim() ? title + ": " + description.trim() : title,
      data: { taskId, type: "task-reminder-now" },
      android: { channelId: notificationChannelId, pressAction: { id: "default" } },
    });
  } catch (error) {
    if (error instanceof ReminderNotificationError) throw error;
    throw new ReminderNotificationError("display-failed", "Android could not display this reminder. Check notification settings and try again.");
  }
}

export async function scheduleTaskReminder(
  taskId: string,
  title: string,
  scheduledAt: string,
  reminderEnabled: boolean,
  repeatType: ReminderRepeatType = "NONE",
  completed = false,
): Promise<string | null> {
  if (!reminderEnabled || completed) return null;
  if (Platform.OS === "web") {
    throw new ReminderNotificationError("unsupported", "Local notifications are only available in the mobile app.");
  }

  const date = new Date(scheduledAt);
  if (Number.isNaN(date.getTime())) {
    throw new ReminderNotificationError("invalid-time", "The reminder time is invalid. Edit the task and choose a valid time.");
  }
  if (date.getTime() <= Date.now() && repeatType === "NONE") {
    throw new ReminderNotificationError("invalid-time", "The reminder time must be in the future. Edit the task to choose a later time.");
  }

  try {
    const notificationChannelId = await prepareNotificationChannel();
    await ensureExactAlarmPermission();

    const trigger: any = {
      type: TriggerType.TIMESTAMP,
      timestamp: date.getTime(),
    };
    if (repeatType === "DAILY") trigger.repeatFrequency = RepeatFrequency.DAILY;
    if (repeatType === "WEEKLY") trigger.repeatFrequency = RepeatFrequency.WEEKLY;
    // Notifee has no native MONTHLY repeat frequency; schedule its next occurrence.

    return await notifee.createTriggerNotification({
      title: "SmritiCare Reminder",
      body: title,
      data: { taskId, type: "task-reminder", repeatType },
      android: { channelId: notificationChannelId, pressAction: { id: "default" } },
    }, trigger);
  } catch (error) {
    if (error instanceof ReminderNotificationError) throw error;
    throw new ReminderNotificationError("schedule-failed", "Android could not schedule this reminder. The task is saved, but no notification is active.");
  }
}

export async function cancelTaskReminder(notificationId: string | null): Promise<void> {
  if (!notificationId) return;
  try {
    await notifee.cancelTriggerNotification(notificationId);
  } catch (error) {
    console.error("CANCEL TASK REMINDER ERROR:", error);
  }
}

export async function cancelTaskRemindersByTaskId(taskId: string): Promise<void> {
  if (!taskId) return;
  try {
    const scheduled = await notifee.getTriggerNotifications();
    for (const item of scheduled) {
      if (String(item.notification.data?.taskId ?? "") === taskId && item.notification.id) {
        await notifee.cancelTriggerNotification(item.notification.id);
      }
    }
  } catch (error) {
    console.error("CANCEL TASK REMINDERS ERROR:", error);
  }
}

export async function cancelAllTaskReminders(): Promise<void> {
  try {
    const scheduled = await notifee.getTriggerNotifications();
    for (const item of scheduled) {
      if (item.notification.data?.taskId && item.notification.id) {
        await notifee.cancelTriggerNotification(item.notification.id);
      }
    }
  } catch (error) {
    console.error("CANCEL ALL SMRITICARE REMINDERS ERROR:", error);
  }
}

export async function getScheduledTaskReminders() {
  try {
    const scheduled = await notifee.getTriggerNotifications();
    return scheduled.filter((item) => Boolean(item.notification.data?.taskId));
  } catch (error) {
    console.error("GET SCHEDULED TASK REMINDERS ERROR:", error);
    return [];
  }
}
