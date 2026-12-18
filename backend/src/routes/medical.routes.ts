import { Router } from "express";
import { authenticate } from "../middleware/auth.middleware";
import * as controller from "../controllers/medicalAccess.controller";
import * as docs from "../controllers/medicalDocument.controller";
import multer from "multer";
import * as appointments from "../controllers/doctorAppointment.controller";
import { handleMedicalUploadError, UnsupportedMedicalDocumentTypeError } from "../middleware/medicalUploadError.middleware";

const router = Router();
router.use(authenticate);
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024, files: 1 }, fileFilter: (_req, file, cb) => {
  if (!["application/pdf", "image/jpeg", "image/png"].includes(file.mimetype)) {
    cb(new UnsupportedMedicalDocumentTypeError());
    return;
  }
  cb(null, true);
} });
router.get("/access", controller.list);
router.get("/patients/:patientId/access", controller.caregiverAccess);
router.post("/access/:caregiverId", controller.grant);
router.put("/access/:caregiverId", controller.update);
router.delete("/access/:caregiverId", controller.revoke);
router.post(
  "/documents/upload",
  (req, res, next) => upload.single("file")(req, res, (error: unknown) => {
    if (error) return handleMedicalUploadError(error, req, res, next);
    next();
  }),
  docs.upload,
);
router.get("/documents", docs.list);
router.get("/documents/:id/download", docs.download);
router.get("/documents/:id", docs.get);
router.put("/documents/:id", docs.update);
router.delete("/documents/:id", docs.archive);
router.post("/appointments", appointments.create);
router.get("/appointments", appointments.list);
router.get("/appointments/:id", appointments.get);
router.put("/appointments/:id", appointments.update);
router.delete("/appointments/:id", appointments.archive);
export default router;
