import { readKey } from '../idempotency.js';
import { log } from '../logging/logger.js';

function sendCreated(response, result) {
  response.status(result.replayed ? 200 : 201).json(result.record);
}

export function createClinicController(service) {
  return {
    getPatients(request, response) {
      log('controller', 'getPatients');
      response.json(service.listPatients(request.query));
    },

    createPatient(request, response) {
      log('controller', 'createPatient');
      const key = readKey(request.get('Idempotency-Key'));
      sendCreated(response, service.addPatient(request.body, key));
    },

    getDoctors(request, response) {
      log('controller', 'getDoctors');
      response.json(service.listDoctors(request.query));
    },

    createDoctor(request, response) {
      log('controller', 'createDoctor');
      const key = readKey(request.get('Idempotency-Key'));
      sendCreated(response, service.addDoctor(request.body, key));
    },

    getAppointments(request, response) {
      log('controller', 'getAppointments');
      response.json(service.listAppointments(request.query));
    },

    createAppointment(request, response) {
      log('controller', 'createAppointment');
      const key = readKey(request.get('Idempotency-Key'));
      sendCreated(response, service.addAppointment(request.body, key));
    },
  };
}
