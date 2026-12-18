import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus, platform } from 'node:os';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

const directory = 'reports/performance';
const dataset = { patients: 1000, doctors: 50, appointments: 5000 };
const concurrency = 10;
const requests = 1000;

const round = (value) => Number(value.toFixed(2));

function percentiles(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const at = (p) => round(sorted[Math.ceil(sorted.length * p) - 1]);

  return {
    p50: at(0.5),
    p95: at(0.95),
    p99: at(0.99),
  };
}

async function startServer() {
  const { default: app } = await import('../src/app.js');
  const { default: db } = await import('../src/config/database.js');

  const patient = db.prepare('INSERT INTO patients (name, phone) VALUES (?, ?)');

  const doctor = db.prepare('INSERT INTO doctors (name, specialization) VALUES (?, ?)');

  const appointment = db.prepare(
    'INSERT INTO appointments (patient_id, doctor_id, date) VALUES (?, ?, ?)',
  );

  db.transaction(() => {
    for (let i = 1; i <= dataset.patients; i++) {
      patient.run('Test patient ' + i, '000' + i);
    }

    for (let i = 1; i <= dataset.doctors; i++) {
      doctor.run('Test doctor ' + i, 'Test specialization');
    }

    for (let i = 0; i < dataset.appointments; i++) {
      appointment.run((i % dataset.patients) + 1, (i % dataset.doctors) + 1, '2026-01-01');
    }
  })();

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');

  process.send({ port: server.address().port });

  await once(process, 'message');

  const cpu = process.cpuUsage();
  const loop = performance.eventLoopUtilization();
  const started = performance.now();

  process.send({ ready: true });

  await once(process, 'message');

  const duration = performance.now() - started;
  const usage = process.cpuUsage(cpu);
  const eventLoop = performance.eventLoopUtilization(loop);

  const metrics = {
    wallMs: round(duration),
    cpuMs: round((usage.user + usage.system) / 1000),
    cpuPercent: round((usage.user + usage.system) / (duration * 10)),
    eventLoopActiveMs: round(eventLoop.active),
    eventLoopIdleMs: round(eventLoop.idle),
    peakRssMiB: round(process.resourceUsage().maxRSS / 1024),
    heapUsedMiB: round(process.memoryUsage().heapUsed / 1048576),
  };

  const counts = {};
  const indexes = {};

  for (const table of ['patients', 'doctors', 'appointments', 'idempotency_records']) {
    counts[table] = db.prepare('SELECT count(*) AS n FROM ' + table).get().n;
    indexes[table] = db.pragma('index_list(' + table + ')');
  }

  const plans = {
    appointments: db
      .prepare(
        'EXPLAIN QUERY PLAN SELECT id, patient_id, doctor_id, date FROM appointments ORDER BY id DESC',
      )
      .all(),

    patients: db
      .prepare('EXPLAIN QUERY PLAN SELECT id, name, phone FROM patients ORDER BY id DESC')
      .all(),

    idempotency: db
      .prepare(
        'EXPLAIN QUERY PLAN SELECT request_hash, response_json FROM idempotency_records WHERE operation = ? AND request_key = ?',
      )
      .all('appointments', 'load-9'),
  };

  server.closeAllConnections();

  await new Promise((resolve) => server.close(resolve));

  db.close();

  process.send({ metrics, counts, indexes, plans });
  process.disconnect();
}

async function request(base, index) {
  const kind = index % 10;

  const operation =
    kind < 6 ? 'appointments' : kind < 8 ? 'patients' : kind === 8 ? 'doctors' : 'create';

  const create = operation === 'create';
  const started = performance.now();

  const response = await fetch(
    base + '/api/' + (create ? 'appointments' : operation + '?limit=100'),
    {
      method: create ? 'POST' : 'GET',
      headers: create
        ? {
            'Content-Type': 'application/json',
            'Idempotency-Key': 'load-' + index,
          }
        : {},
      body: create
        ? JSON.stringify({
            patientId: 1,
            doctorId: 1,
            date: '2026-01-01',
          })
        : undefined,
      signal: AbortSignal.timeout(30000),
    },
  );

  const body = await response.text();
  const duration = performance.now() - started;
  const data = JSON.parse(body);

  return {
    operation,
    duration,
    ok:
      response.status === (create ? 201 : 200) &&
      (create ? Number.isInteger(data.id) : Array.isArray(data)),
    rows: Array.isArray(data) ? data.length : 1,
    bytes: Buffer.byteLength(body),
  };
}

async function run(label, profile) {
  const child = fork(fileURLToPath(import.meta.url), ['--server'], {
    env: { ...process.env, NODE_ENV: 'test' },
    execArgv: profile
      ? ['--cpu-prof', '--cpu-prof-dir=' + directory, '--cpu-prof-name=' + label + '.cpuprofile']
      : [],
    stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
  });

  const exit = once(child, 'exit');

  const receive = () =>
    Promise.race([
      once(child, 'message', {
        signal: AbortSignal.timeout(120000),
      }).then(([value]) => value),
      exit.then(([code]) => {
        throw new Error('Server exited: ' + code);
      }),
    ]);

  try {
    const { port } = await receive();
    const base = 'http://127.0.0.1:' + port;

    const version = await (await fetch(base + '/version')).json();

    for (let i = 0; i < 10; i++) {
      await request(base, 0);
    }

    let reply = receive();
    child.send('start');
    await reply;

    const results = [];
    let next = 0;
    const started = performance.now();

    await Promise.all(
      Array.from({ length: concurrency }, async () => {
        while (next < requests) {
          results.push(await request(base, next++));
        }
      }),
    );

    const duration = performance.now() - started;

    reply = receive();
    child.send('stop');

    const server = await reply;
    const [code] = await exit;

    if (code !== 0) {
      throw new Error('Server exited: ' + code);
    }

    const byOperation = {};

    for (const operation of ['appointments', 'patients', 'doctors', 'create']) {
      const items = results.filter((item) => item.operation === operation);

      byOperation[operation] = {
        requests: items.length,
        ...percentiles(items.map((item) => item.duration)),
        meanRows: round(items.reduce((sum, item) => sum + item.rows, 0) / items.length),
        meanBytes: round(items.reduce((sum, item) => sum + item.bytes, 0) / items.length),
      };
    }

    return {
      version,
      ...percentiles(results.map((item) => item.duration)),
      requestsPerSecond: round(requests / (duration / 1000)),
      errors: results.filter((item) => !item.ok).length,
      byOperation,
      ...server,
    };
  } finally {
    if (child.connected) {
      child.kill();
    }
  }
}

if (process.argv.includes('--server')) {
  await startServer();
} else {
  const label = process.argv.find((arg) => arg.startsWith('--label='))?.slice(8) || 'baseline';

  if (!/^[a-z0-9-]+$/i.test(label)) {
    throw new Error('Invalid label');
  }

  const profile = process.argv.includes('--profile');

  mkdirSync(directory, { recursive: true });

  const runs = [];

  for (let i = 0; i < (profile ? 1 : 3); i++) {
    const result = await run(label, profile);
    runs.push(result);
    console.log(JSON.stringify({ run: i + 1, ...result }, null, 2));
  }

  const report = {
    label,
    profile,
    environment: {
      node: process.version,
      os: platform(),
      cpu: cpus()[0].model,
    },
    dataset,
    concurrency,
    requests,
    runs,
  };

  const output = directory + '/' + label + (profile ? '-profile' : '') + '.json';

  writeFileSync(output, JSON.stringify(report, null, 2) + '\n');

  console.log('Report: ' + output);

  if (runs.some((item) => item.errors !== 0)) {
    process.exitCode = 1;
  }
}
