import type { DoctorAppointment } from "../../../web/src/api/types";

export type AppointmentFilter = "Upcoming" | "Today" | "Past" | "Cancelled";

export const matchesAppointmentFilter = (appointment: DoctorAppointment, filter: AppointmentFilter, now = new Date()): boolean => {
  const date = new Date(appointment.appointmentDate);
  const today = date.toDateString() === now.toDateString();
  if (filter === "Cancelled") return appointment.status === "CANCELLED";
  if (appointment.status === "CANCELLED") return false;
  if (filter === "Today") return today;
  if (filter === "Past") return date < now && !today;
  return date >= now && !today;
};
