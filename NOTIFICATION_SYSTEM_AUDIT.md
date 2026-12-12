# Reminder and Notification Audit

## Root causes found

- Task persistence and local notification scheduling are separate operations. The previous flow could save a task while hiding a scheduling failure behind a generic notification-permission message.
- Android notification permission, a blocked notification channel, and Android exact-alarm access are distinct conditions. A valid task timestamp alone does not prove a device reminder is scheduled.
- The task card placed a long “Remind” label in a narrow action row, allowing controls and task text to crowd each other on phone widths.
- Notifee has no monthly repeat frequency in this implementation; MONTHLY currently schedules only the selected next occurrence.

## Fixes made

- Added a typed reminder error for denied notifications, blocked channel, disabled exact alarms, invalid time, unsupported platform, and schedule/display failure.
- Request notification authorization, create/check the reminder channel, and check Android exact-alarm settings before scheduling. Settings actions open the relevant Android settings screen.
- Added `SCHEDULE_EXACT_ALARM` to the manifest. Users may still need to grant the special alarm permission in Android Settings.
- Use `displayNotification` for “remind now” rather than creating a timestamp trigger one second in the future.
- Task creation now reports “task saved” separately from “reminder scheduled”; it never claims a notification is active unless Notifee returns an ID. Failures explain the issue and offer Settings when applicable.
- Track scheduled task IDs from Notifee and show “Reminder scheduled” or “Reminder not scheduled”. Reconcile reminders after task load; cancel on deletion/completion and reschedule when a task is reopened.
- Rework the card for phone widths with wrapping titles, stacked actions, clear time/category/status, and larger touch targets.

## Verification and limits

- TypeScript check and Jest: PASS.
- Android release build: see `FINAL_BUG_FIX_REPORT.md` for the actual result.
- No Android device was available to grant permissions, receive an alarm, or verify post-restart delivery. ADB failed to start.
- Exact-alarm and notification settings remain user-controlled. Monthly recurrence is not implemented beyond the next occurrence; daily and weekly use Notifee repeat triggers. Reminder behavior must be verified on the target Android version before describing delivery as production-confirmed.
