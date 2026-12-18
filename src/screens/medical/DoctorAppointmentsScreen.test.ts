import { matchesAppointmentFilter } from "./appointmentFilters";
import type { DoctorAppointment } from "../../../web/src/api/types";
import { appointmentDateTimeToIso, splitAppointmentDateTime } from "./appointmentDateTime";

const appointment = (appointmentDate: string, status: DoctorAppointment["status"] = "UPCOMING"): DoctorAppointment => ({
  id: "appointment-1", patientId: "patient-1", doctorName: "Dr. Rao", hospitalName: null, specialty: null,
  appointmentDate, address: null, contactNumber: null, notes: null, status, createdAt: appointmentDate,
  updatedAt: appointmentDate, deletedAt: null,
});

describe("appointment dashboard filtering", () => {
  const now = new Date("2026-12-17T12:00:00.000Z");
  it("separates today's, future, and past appointments", () => {
    expect(matchesAppointmentFilter(appointment("2026-12-17T09:00:00.000Z"), "Today", now)).toBe(true);
    expect(matchesAppointmentFilter(appointment("2026-12-18T09:00:00.000Z"), "Upcoming", now)).toBe(true);
    expect(matchesAppointmentFilter(appointment("2026-12-16T09:00:00.000Z", "COMPLETED"), "Past", now)).toBe(true);
  });
  it("keeps cancelled visits in their own filter", () => {
    const cancelled = appointment("2026-12-18T09:00:00.000Z", "CANCELLED");
    expect(matchesAppointmentFilter(cancelled, "Cancelled", now)).toBe(true);
    expect(matchesAppointmentFilter(cancelled, "Upcoming", now)).toBe(false);
  });

  it("converts a selected local date and time to the backend ISO timestamp", () => {
    const value = appointmentDateTimeToIso("2026-12-25", "10:30");
    expect(value).not.toBeNull();
    expect(new Date(value ?? "").getTime()).toBeGreaterThan(0);
  });

  it("rejects impossible dates and invalid clock times", () => {
    expect(appointmentDateTimeToIso("2026-02-30", "10:30")).toBeNull();
    expect(appointmentDateTimeToIso("2026-12-25", "24:00")).toBeNull();
    expect(appointmentDateTimeToIso("2026-12-25", "10:60")).toBeNull();
  });

  it("splits stored backend timestamps into local date picker values", () => {
    const parts = splitAppointmentDateTime("2026-12-25T10:30:00.000Z");
    expect(parts.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(parts.time).toMatch(/^\d{2}:\d{2}$/);
    expect(splitAppointmentDateTime("invalid")).toEqual({ date: "", time: "" });
  });
});
