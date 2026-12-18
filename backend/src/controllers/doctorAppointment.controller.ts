import { Response } from "express";
import { AuthenticatedRequest } from "../middleware/auth.middleware";
import * as service from "../services/doctorAppointment.service";
function actor(req: AuthenticatedRequest) { if (!req.userId) throw new Error("Authentication required."); return req.userId; }
function fail(res: Response, error: unknown) { const message = error instanceof Error ? error.message : "Unable to complete appointment request."; const status = message.includes("not found") ? 404 : message.includes("not authorized") ? 403 : 400; return res.status(status).json({ success: false, message }); }
export async function create(req: AuthenticatedRequest, res: Response) { try { return res.status(201).json({ success: true, appointment: await service.createAppointment(actor(req), req.body || {}) }); } catch(e) { return fail(res,e); } }
export async function list(req: AuthenticatedRequest, res: Response) { try { return res.json({ success: true, appointments: await service.listAppointments(actor(req), typeof req.query.patientId === "string" ? req.query.patientId : actor(req)) }); } catch(e) { return fail(res,e); } }
export async function get(req: AuthenticatedRequest, res: Response) { try { return res.json({ success: true, appointment: await service.getAppointment(actor(req), String(req.params.id)) }); } catch(e) { return fail(res,e); } }
export async function update(req: AuthenticatedRequest, res: Response) { try { return res.json({ success: true, appointment: await service.updateAppointment(actor(req), String(req.params.id), req.body || {}) }); } catch(e) { return fail(res,e); } }
export async function archive(req: AuthenticatedRequest, res: Response) { try { return res.json({ success: true, appointment: await service.archiveAppointment(actor(req), String(req.params.id)) }); } catch(e) { return fail(res,e); } }
