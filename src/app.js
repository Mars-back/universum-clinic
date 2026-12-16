import db from './config/database.js';
import { createClinicRepository } from './repositories/clinic.repository.js';
import { createContainer } from './container.js';

const repository = createClinicRepository(db);
const app = createContainer(repository);

export default app;
