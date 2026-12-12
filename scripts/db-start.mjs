/**
 * Start the local MongoDB container used for development.
 *
 *   npm run db:start
 *
 * If the container does not exist yet, it is created with a single-node
 * replica set. Replica set is needed because Prisma uses transactions.
 */
import { execSync } from 'node:child_process';

const NAME = 'ecell-mongo';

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

const exists = tryRun(`docker inspect --format "{{.Name}}" ${NAME}`);

if (!exists) {
  console.log('Creating container ' + NAME + ' ...');
  run(
    `docker run -d --name ${NAME} -p 27017:27017 -v ecell-mongo-data:/data/db ` +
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
if (state === null) {
  run(
    `docker exec ${NAME} mongosh --quiet --eval ` +
      `"rs.initiate({_id:'rs0',members:[{_id:0,host:'127.0.0.1:27017'}]})"`
  );
  await new Promise(r => setTimeout(r, 8000));
}

console.log(`${NAME} is running on 127.0.0.1:27017`);
