import { createHttpApp } from './http-app.js';
import { createClinicController } from './controllers/clinic.controller.js';
import { createClinicService } from './services/clinic.service.js';
import { createClinicReader } from '../packages/clinic-reader/index.ts';
import { invalid } from './errors.js';

export function createContainer(repository) {
  const reader = createClinicReader(repository, invalid);
  const service = createClinicService(repository, reader);
  const controller = createClinicController(service);

  return createHttpApp(controller);
}
