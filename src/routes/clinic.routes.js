import { Router } from 'express';

export function createClinicRoutes(controller) {
  const router = Router();

  router.get('/patients', controller.getPatients);
  router.post('/patients', controller.createPatient);

  router.get('/doctors', controller.getDoctors);
  router.post('/doctors', controller.createDoctor);

  router.get('/appointments', controller.getAppointments);
  router.post('/appointments', controller.createAppointment);

  return router;
}
