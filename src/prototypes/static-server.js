import { createContainer } from '../container.js';
import { createMemoryRepository } from './in-memory-clinic.repository.js';

const repository = createMemoryRepository();
const app = createContainer(repository);

const port = Number(process.env.PORT ?? 3001);

const server = app.listen(port, '127.0.0.1', () => {
  console.log(`Prototype: http://127.0.0.1:${server.address().port}`);
});
