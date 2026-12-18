import { Response } from "express";
import { AuthenticatedRequest } from "../middleware/auth.middleware";
import * as service from "../services/medicalDocument.service";
function actor(req: AuthenticatedRequest) { if (!req.userId) throw new Error("Authentication required."); return req.userId; }
function fail(res: Response, error: unknown) { const message = error instanceof Error ? error.message : "Unable to complete medical document request."; const status = message.includes("not found") ? 404 : message.includes("not authorized") ? 403 : 400; return res.status(status).json({ success: false, message }); }
export async function upload(req: AuthenticatedRequest, res: Response) { try { return res.status(201).json({ success: true, document: await service.uploadDocument(actor(req), { ...req.body, file: req.file }) }); } catch(e) { return fail(res,e); } }
export async function list(req: AuthenticatedRequest, res: Response) { try { return res.json({ success:true, documents: await service.listDocuments(actor(req), typeof req.query.patientId === "string" ? req.query.patientId : actor(req)) }); } catch(e) { return fail(res,e); } }
export async function get(req: AuthenticatedRequest, res: Response) { try { return res.json({ success:true, document: await service.getDocument(actor(req), String(req.params.id)) }); } catch(e) { return fail(res,e); } }
export async function download(req: AuthenticatedRequest, res: Response) { try { return res.json({ success:true, ...await service.downloadDocument(actor(req), String(req.params.id)) }); } catch(e) { return fail(res,e); } }
export async function update(req: AuthenticatedRequest, res: Response) { try { return res.json({ success:true, document: await service.updateDocument(actor(req), String(req.params.id), req.body || {}) }); } catch(e) { return fail(res,e); } }
export async function archive(req: AuthenticatedRequest, res: Response) { try { return res.json({ success:true, document: await service.archiveDocument(actor(req), String(req.params.id)) }); } catch(e) { return fail(res,e); } }
