import { Response } from "express";
import { AuthenticatedRequest } from "../middleware/auth.middleware";
import * as medicalAccess from "../services/medicalAccess.service";

function actor(req: AuthenticatedRequest): string {
  if (!req.userId) throw new Error("Authentication required.");
  return req.userId;
}
function caregiver(req: AuthenticatedRequest): string {
  const id = req.params.caregiverId;
  if (!id || Array.isArray(id) || id.length > 128) throw new Error("Invalid caregiver ID.");
  return id;
}
function fail(res: Response, error: unknown) {
  const message = error instanceof Error ? error.message : "Unable to update medical access.";
  const status = message.includes("Only patients") ? 403 : message.includes("not connected") ? 409 : message.includes("not found") ? 404 : message.includes("Invalid") || message.includes("required") || message.includes("Unknown") ? 400 : 403;
  return res.status(status).json({ success: false, message });
}
function permissions(body: unknown) {
  if (!body || typeof body !== "object" || Array.isArray(body) || "patientId" in body) throw new Error("Invalid permission request.");
  return medicalAccess.validatePermissions(body);
}

export async function list(req: AuthenticatedRequest, res: Response) {
  try { return res.json({ success: true, caregivers: await medicalAccess.listPatientMedicalAccess(actor(req)) }); }
  catch (error) { return fail(res, error); }
}
export async function caregiverAccess(req: AuthenticatedRequest, res: Response) {
  try {
    const patientId = req.params.patientId;
    if (!patientId || Array.isArray(patientId) || patientId.length > 128) throw new Error("Invalid patient ID.");
    return res.json({ success: true, ...await medicalAccess.getCaregiverMedicalPermissions(patientId, actor(req)) });
  } catch (error) { return fail(res, error); }
}
export async function grant(req: AuthenticatedRequest, res: Response) {
  try { return res.status(201).json({ success: true, grant: await medicalAccess.setPatientMedicalAccess(actor(req), caregiver(req), permissions(req.body)) }); }
  catch (error) { return fail(res, error); }
}
export async function update(req: AuthenticatedRequest, res: Response) {
  try { return res.json({ success: true, grant: await medicalAccess.setPatientMedicalAccess(actor(req), caregiver(req), permissions(req.body)) }); }
  catch (error) { return fail(res, error); }
}
export async function revoke(req: AuthenticatedRequest, res: Response) {
  try { return res.json({ success: true, result: await medicalAccess.revokePatientMedicalAccess(actor(req), caregiver(req)) }); }
  catch (error) { return fail(res, error); }
}
