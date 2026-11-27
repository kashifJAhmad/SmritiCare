import notifee, {
  AndroidImportance,
  TriggerType,
  RepeatFrequency,
} from "@notifee/react-native";
import { Platform } from "react-native";

export type ReminderRepeatType = "NONE" | "DAILY" | "WEEKLY" | "MONTHLY";

export async function requestNotificationPermission(): Promise<boolean> {
  try {
    const settings = await notifee.requestPermission();
    if (Platform.OS === "android") {
      await notifee.createChannel({
        id: "task-reminders",
        name: "Task Reminders",
        description: "Reminders for scheduled SmritiCare activities.",
        importance: AndroidImportance.HIGH,
        vibration: true,
        vibrationPattern: [0, 250, 250, 250],
      });
    }
    return settings.authorizationStatus >= 1;
  } catch (error) {
    console.error("NOTIFICATION PERMISSION ERROR:", error);
    return false;
  }
}

const channelId = Platform.OS === "android" ? "task-reminders" : undefined;

export async function sendTaskReminderNow(
  taskId: string,
  title: string,
  description?: string | null,
): Promise<boolean> {
  try {
    if (Platform.OS === "web" || !(await requestNotificationPermission())) return false;

    const id = await notifee.createTriggerNotification({
      title: "SmritiCare Reminder",
      body: description?.trim() ? `${title}: ${description.trim()}` : title,
      data: { taskId, type: "task-reminder-now" },
      android: { channelId: channelId!, pressAction: { id: "default" } },
    }, {
      type: TriggerType.TIMESTAMP,
      timestamp: Date.now() + 1000,
    });

    return Boolean(id);
  } catch (error) {
    console.error("SEND TASK REMINDER ERROR:", error);
    return false;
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
  try {
    if (Platform.OS === "web" || !reminderEnabled || completed) return null;
    if (!(await requestNotificationPermission())) return null;

    const date = new Date(scheduledAt);
    if (Number.isNaN(date.getTime())) throw new Error("Invalid reminder date.");
    if (date.getTime() <= Date.now() && repeatType === "NONE") {
      throw new Error("Reminder time must be in the future.");
    }

    const trigger: any = {
      type: TriggerType.TIMESTAMP,
      timestamp: date.getTime(),
    };

    if (repeatType === "DAILY") trigger.repeatFrequency = RepeatFrequency.DAILY;
    if (repeatType === "WEEKLY") trigger.repeatFrequency = RepeatFrequency.WEEKLY;

    // Notifee has no native MONTHLY repeat frequency.
    // Monthly reminders are currently scheduled for their next occurrence only.

    return await notifee.createTriggerNotification({
      title: "SmritiCare Reminder",
      body: title,
      data: { taskId, type: "task-reminder", repeatType },
      android: { channelId: channelId!, pressAction: { id: "default" } },
    }, trigger);
  } catch (error) {
    console.error("SCHEDULE TASK REMINDER ERROR:", error);
    return null;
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
