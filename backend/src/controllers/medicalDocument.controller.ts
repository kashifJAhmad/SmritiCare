import { Response } from "express";
import { AuthenticatedRequest } from "../middleware/auth.middleware";
import * as service from "../services/medicalDocument.service";
import { MedicalDocumentServiceError } from "../services/medicalDocument.service";
function actor(req: AuthenticatedRequest) { if (!req.userId) throw new Error("Authentication required."); return req.userId; }
function fail(res: Response, error: unknown) {
  if (error instanceof MedicalDocumentServiceError) {
    return res.status(error.status).json({ success: false, code: error.code, message: error.message });
  }
  // Never infer an HTTP status by searching arbitrary AWS/Prisma error text.
  // Upstream errors are logged without request bodies, object keys, or identity data.
  console.error("[MedicalDocument] Request failed with an unexpected internal error.");
  return res.status(500).json({ success: false, code: "MEDICAL_DOCUMENT_ERROR", message: "Unable to complete the medical document request. Please retry." });
}
export async function upload(req: AuthenticatedRequest, res: Response) { try { return res.status(201).json({ success: true, document: await service.uploadDocument(actor(req), { ...req.body, file: req.file }) }); } catch(e) { return fail(res,e); } }
export async function list(req: AuthenticatedRequest, res: Response) { try { return res.json({ success:true, documents: await service.listDocuments(actor(req), typeof req.query.patientId === "string" ? req.query.patientId : actor(req)) }); } catch(e) { return fail(res,e); } }
export async function get(req: AuthenticatedRequest, res: Response) { try { return res.json({ success:true, document: await service.getDocument(actor(req), String(req.params.id)) }); } catch(e) { return fail(res,e); } }
export async function download(req: AuthenticatedRequest, res: Response) { try { return res.json({ success:true, ...await service.downloadDocument(actor(req), String(req.params.id)) }); } catch(e) { return fail(res,e); } }
export async function update(req: AuthenticatedRequest, res: Response) { try { return res.json({ success:true, document: await service.updateDocument(actor(req), String(req.params.id), req.body || {}) }); } catch(e) { return fail(res,e); } }
export async function archive(req: AuthenticatedRequest, res: Response) { try { return res.json({ success:true, document: await service.archiveDocument(actor(req), String(req.params.id)) }); } catch(e) { return fail(res,e); } }
