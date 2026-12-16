import { createHttpApp } from './http-app.js';
import { createClinicController } from './controllers/clinic.controller.js';
import { createClinicService } from './services/clinic.service.js';

export function createContainer(repository) {
  const service = createClinicService(repository);
  const controller = createClinicController(service);

  return createHttpApp(controller);
}
