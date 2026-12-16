import { readKey } from '../idempotency.js';
import { log } from '../logging/logger.js';

function sendCreated(response, result) {
  response.status(result.replayed ? 200 : 201).json(result.record);
}

export function createClinicController(service) {
  return {
    getPatients(_request, response) {
      log('controller', 'getPatients');
      response.json(service.listPatients());
    },

    createPatient(request, response) {
      log('controller', 'createPatient');
      const key = readKey(request.get('Idempotency-Key'));
      sendCreated(response, service.addPatient(request.body, key));
    },

    getDoctors(_request, response) {
      log('controller', 'getDoctors');
      response.json(service.listDoctors());
    },

    createDoctor(request, response) {
      log('controller', 'createDoctor');
      const key = readKey(request.get('Idempotency-Key'));
      sendCreated(response, service.addDoctor(request.body, key));
    },

    getAppointments(_request, response) {
      log('controller', 'getAppointments');
      response.json(service.listAppointments());
    },

    createAppointment(request, response) {
      log('controller', 'createAppointment');
      const key = readKey(request.get('Idempotency-Key'));
      sendCreated(response, service.addAppointment(request.body, key));
    },
  };
}
