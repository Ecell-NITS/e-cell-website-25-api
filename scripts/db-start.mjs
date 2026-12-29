/**
 * Start the local MongoDB container used for development.
 *
 *   pnpm db:start
 *
 * Data is stored in the project folder .local-mongo/ (ignored by git).
 * If the container does not exist yet, it is created with a single-node
 * replica set. Replica set is needed because Prisma uses transactions.
 */
import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

const NAME = 'ecell-mongo';
const DATA_DIR = path.resolve(process.cwd(), '.local-mongo');

function run(cmd) {
  return execSync(cmd, { stdio: 'pipe' }).toString().trim();
}

function tryRun(cmd) {
  try {
    return run(cmd);
  } catch {
    return null;
  }
}

mkdirSync(DATA_DIR, { recursive: true });

const exists = tryRun(`docker inspect --format "{{.Name}}" ${NAME}`);

if (exists) {
  // Recreate the container if it still uses the old named volume.
  const mount = tryRun(`docker inspect --format "{{range .Mounts}}{{.Source}}{{end}}" ${NAME}`);
  if (mount !== DATA_DIR) {
    console.log('Switching ' + NAME + ' to the local data folder ...');
    run(`docker rm -f ${NAME}`);
  }
}

const stillExists = tryRun(`docker inspect --format "{{.Name}}" ${NAME}`);

if (!stillExists) {
  console.log('Creating container ' + NAME + ' ...');
  run(
    `docker run -d --name ${NAME} -p 27017:27017 -v "${DATA_DIR}:/data/db" ` +
      `mongo:7 --replSet rs0 --bind_ip_all`
  );
} else {
  run(`docker start ${NAME}`);
}

// Wait for mongo to answer.
let ready = false;
for (let i = 0; i < 30; i++) {
  if (tryRun(`docker exec ${NAME} mongosh --quiet --eval "1"`) === '1') {
    ready = true;
    break;
  }
  await new Promise(r => setTimeout(r, 2000));
}

if (!ready) {
  console.error('MongoDB did not start. Check: docker logs ' + NAME);
  process.exit(1);
}

// First boot: create the replica set.
const state = tryRun(`docker exec ${NAME} mongosh --quiet --eval "rs.status().myState"`);
if (state === null || state === '') {
  run(
    `docker exec ${NAME} mongosh --quiet --eval ` +
      `"rs.initiate({_id:'rs0',members:[{_id:0,host:'127.0.0.1:27017'}]})"`
  );
  await new Promise(r => setTimeout(r, 8000));
}

console.log(`${NAME} is running on 127.0.0.1:27017`);
console.log('Data folder: ' + DATA_DIR);
