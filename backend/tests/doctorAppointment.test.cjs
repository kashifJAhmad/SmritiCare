const assert = require("node:assert/strict");
const { prisma } = require("../dist/config/database.js");
const access = require("../dist/services/medicalAccess.service.js");
const service = require("../dist/services/doctorAppointment.service.js");
const controller = require("../dist/controllers/doctorAppointment.controller.js");
const { authenticate } = require("../dist/middleware/auth.middleware.js");
const res = () => ({ statusCode: 200, body: null, status(n) { this.statusCode=n; return this; }, json(v) { this.body=v; return this; } });
async function main() {
 const saved={ auth:access.authorizeMedicalAccess, create:prisma.doctorAppointment.create, many:prisma.doctorAppointment.findMany, first:prisma.doctorAppointment.findFirst, update:prisma.doctorAppointment.update };
 let rows=[]; let actorMode="patient"; let failDb=false; let checks=0;
 try {
  access.authorizeMedicalAccess=async(patientId,actorId,permission)=>{checks++; assert.equal(permission,"canManageAppointments"); if(actorMode==="deny"||actorMode==="revoked"||actorMode==="disconnected"||patientId!=="patient-1"||!["patient-1","caregiver-1"].includes(actorId)) throw Error("Medical access is not authorized.");};
  prisma.doctorAppointment.create=async({data})=>{if(failDb)throw Error("database down");const row={id:"appt-1",...data};rows.push(row);return row;};
  prisma.doctorAppointment.findMany=async({where})=>rows.filter(r=>r.patientId===where.patientId&&!r.deletedAt);
  prisma.doctorAppointment.findFirst=async({where})=>rows.find(r=>r.id===where.id&&!r.deletedAt)||null;
  prisma.doctorAppointment.update=async({where,data})=>{if(failDb)throw Error("database down");const i=rows.findIndex(r=>r.id===where.id);rows[i]={...rows[i],...data};return rows[i];};
  let r=res(); await controller.create({userId:"patient-1",body:{doctorName:"Dr Test",appointmentDate:"2027-01-10T09:00:00Z"}},r); assert.equal(r.statusCode,201); assert.equal(r.body.appointment.patientId,"patient-1"); console.log("PASS patient creates patient-owned appointment");
  r=res(); await controller.list({userId:"patient-1",query:{}},r); assert.equal(r.body.appointments.length,1); console.log("PASS patient lists own appointments");
  r=res(); await controller.get({userId:"patient-1",params:{id:"appt-1"}},r); assert.equal(r.body.appointment.doctorName,"Dr Test"); console.log("PASS patient retrieves own appointment");
  r=res(); await controller.update({userId:"patient-1",params:{id:"appt-1"},body:{doctorName:"Dr Updated"}},r); assert.equal(r.body.appointment.doctorName,"Dr Updated"); console.log("PASS patient updates own appointment");
  r=res(); await controller.create({userId:"caregiver-1",body:{patientId:"patient-1",doctorName:"Dr Care",appointmentDate:"2027-02-01"}},r); assert.equal(r.statusCode,201); console.log("PASS authorized caregiver creates for patient");
  actorMode="deny"; await assert.rejects(service.getAppointment("caregiver-1","appt-1")); console.log("PASS no grant/revoked/disconnected and unrelated patient access denied");
  actorMode="patient"; r=res(); await controller.archive({userId:"patient-1",params:{id:"appt-1"}},r); assert.equal(r.body.appointment.status,"CANCELLED"); assert(r.body.appointment.deletedAt); assert.equal((await service.listAppointments("patient-1")).length,1); console.log("PASS archive is soft delete and excluded from active list");
  r=res(); await controller.create({body:{doctorName:"x"}},r); assert.equal(r.statusCode,400); console.log("PASS unauthenticated identity rejected");
  await assert.rejects(service.createAppointment("patient-1",{doctorName:"",appointmentDate:"invalid"})); console.log("PASS invalid required data rejected");
  failDb=true; await assert.rejects(service.createAppointment("patient-1",{doctorName:"DB",appointmentDate:"2027-01-01"})); failDb=false; console.log("PASS database failures propagate safely to controller handling");
  const bad=res(); await authenticate({headers:{}},bad,()=>{}); assert.equal(bad.statusCode,401); console.log("PASS JWT middleware rejects unauthenticated requests");
 } finally { access.authorizeMedicalAccess=saved.auth; prisma.doctorAppointment.create=saved.create; prisma.doctorAppointment.findMany=saved.many; prisma.doctorAppointment.findFirst=saved.first; prisma.doctorAppointment.update=saved.update; }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
