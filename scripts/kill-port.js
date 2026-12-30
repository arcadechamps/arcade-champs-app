// Stops whatever process is listening on a TCP port (default 8081, the Expo dev server).
// Usage: bun run kill-port [port]   e.g. bun run kill-port 3000
const { execSync } = require('child_process');

const port = String(process.argv[2] || process.env.PORT || 8081);
if (!/^\d{1,5}$/.test(port)) {
  console.error(`Invalid port: ${port}`);
  process.exit(1);
}

function pidsOnPort() {
  try {
    if (process.platform === 'win32') {
      const out = execSync('netstat -ano -p tcp', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      const pids = new Set();
      for (const line of out.split(/\r?\n/)) {
        const cols = line.trim().split(/\s+/);
        // Proto, Local, Foreign, State, PID
        if (cols.length >= 5 && cols[0] === 'TCP' && cols[1].endsWith(`:${port}`) && cols[3] === 'LISTENING') {
          pids.add(cols[4]);
        }
      }
      return [...pids];
    }
    const out = execSync(`lsof -ti tcp:${port} -sTCP:LISTEN`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return out.split(/\s+/).filter(Boolean);
  } catch {
    return []; // no output or no tool means nothing is listening
  }
}

const pids = pidsOnPort();
if (pids.length === 0) {
  console.log(`Nothing is listening on port ${port}.`);
  process.exit(0);
}

for (const pid of pids) {
  try {
    if (process.platform === 'win32') {
      execSync(`taskkill /PID ${pid} /F /T`, { stdio: 'ignore' });
    } else {
      process.kill(Number(pid), 'SIGKILL');
    }
    console.log(`Stopped process ${pid} on port ${port}.`);
  } catch (err) {
    console.error(`Could not stop process ${pid}: ${err.message}`);
  }
}
