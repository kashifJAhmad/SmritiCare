import { prisma } from "../config/database";
import { authorizeMedicalAccess } from "./medicalAccess.service";

const fields = ["doctorName", "hospitalName", "specialty", "address", "contactNumber", "notes", "status"] as const;
function text(value: unknown, max: number, required = false): string | null {
  if (value == null || value === "") { if (required) throw new Error("Doctor name is required."); return null; }
  if (typeof value !== "string" || value.trim().length > max) throw new Error("Invalid appointment details.");
  const result = value.trim(); if (!result && required) throw new Error("Doctor name is required."); return result || null;
}
function dateValue(value: unknown): Date {
  const date = new Date(String(value ?? ""));
  if (!Number.isFinite(date.getTime())) throw new Error("A valid appointment date is required.");
  return date;
}
async function authorized(patientId: string, actorId: string) { await authorizeMedicalAccess(patientId, actorId, "canManageAppointments"); }
function appointmentData(input: Record<string, unknown>, partial: boolean) {
  const data: Record<string, unknown> = {};
  if (!partial || input.doctorName !== undefined) data.doctorName = text(input.doctorName, 160, true);
  for (const field of fields.slice(1)) if (input[field] !== undefined) {
    const value = text(input[field], field === "notes" || field === "address" ? 2000 : 160);
    if (field === "status") { if (value && !["UPCOMING", "COMPLETED", "CANCELLED"].includes(value.toUpperCase())) throw new Error("Invalid appointment status."); data.status = value?.toUpperCase(); }
    else data[field] = value;
  }
  if (!partial || input.appointmentDate !== undefined) data.appointmentDate = dateValue(input.appointmentDate);
  if ((input.patientId !== undefined && input.patientId !== null) || input.deletedAt !== undefined) throw new Error("Appointment ownership fields cannot be changed.");
  return data;
}
export async function createAppointment(actorId: string, input: Record<string, unknown>) {
  const requestedPatientId = input.patientId === undefined ? actorId : text(input.patientId, 128, true)!;
  const patientId = requestedPatientId;
  await authorized(patientId, actorId);
  const validated = appointmentData({ ...input, patientId: undefined }, false);
  const doctorName = validated.doctorName;
  const appointmentDate = validated.appointmentDate;
  if (typeof doctorName !== "string" || !(appointmentDate instanceof Date)) throw new Error("Doctor name and appointment date are required.");
  return prisma.doctorAppointment.create({ data: { ...validated, doctorName, appointmentDate, patientId } });
}
export async function listAppointments(actorId: string, patientId = actorId) {
  await authorized(patientId, actorId);
  return prisma.doctorAppointment.findMany({ where: { patientId, deletedAt: null }, orderBy: { appointmentDate: "asc" } });
}
export async function getAppointment(actorId: string, id: string) {
  const item = await prisma.doctorAppointment.findFirst({ where: { id, deletedAt: null } });
  if (!item) throw new Error("Appointment not found.");
  await authorized(item.patientId, actorId); return item;
}
export async function updateAppointment(actorId: string, id: string, input: Record<string, unknown>) {
  const item = await prisma.doctorAppointment.findFirst({ where: { id, deletedAt: null } });
  if (!item) throw new Error("Appointment not found.");
  await authorized(item.patientId, actorId);
  return prisma.doctorAppointment.update({ where: { id }, data: appointmentData(input, true) });
}
export async function archiveAppointment(actorId: string, id: string) {
  const item = await prisma.doctorAppointment.findFirst({ where: { id, deletedAt: null } });
  if (!item) throw new Error("Appointment not found.");
  await authorized(item.patientId, actorId);
  return prisma.doctorAppointment.update({ where: { id }, data: { status: "CANCELLED", deletedAt: new Date() } });
}
