-- Additive doctor appointment records owned by patients.
CREATE TABLE "DoctorAppointment" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "doctorName" TEXT NOT NULL,
    "hospitalName" TEXT,
    "specialty" TEXT,
    "appointmentDate" TIMESTAMP(3) NOT NULL,
    "address" TEXT,
    "contactNumber" TEXT,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'UPCOMING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    CONSTRAINT "DoctorAppointment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "DoctorAppointment_patientId_deletedAt_appointmentDate_idx"
    ON "DoctorAppointment"("patientId", "deletedAt", "appointmentDate");
CREATE INDEX "DoctorAppointment_patientId_status_appointmentDate_idx"
    ON "DoctorAppointment"("patientId", "status", "appointmentDate");

ALTER TABLE "DoctorAppointment"
    ADD CONSTRAINT "DoctorAppointment_patientId_fkey"
    FOREIGN KEY ("patientId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
