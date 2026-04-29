// Cross-platform port killer for port 3000
// Usage: node scripts/kill-port.js [port]
const { execSync } = require('child_process');
const os = require('os');

const PORT = process.argv[2] || '3000';

console.log(`Checking port ${PORT}...`);

try {
  if (os.platform() === 'win32') {
    // Windows: use netstat -ano to find PID
    const output = execSync(`netstat -ano | findstr :${PORT}`, {
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    const lines = output.trim().split('\n').filter(l => l.includes('LISTENING'));

    if (lines.length === 0) {
      console.log(`Port ${PORT} is not in use. Nothing to kill.`);
      process.exit(0);
    }

    const killedPids = new Set();
    for (const line of lines) {
      const parts = line.trim().split(/\s+/);
      const pid = parts[parts.length - 1];
      if (pid && !killedPids.has(pid)) {
        killedPids.add(pid);
        try {
          execSync(`taskkill /F /PID ${pid}`, { stdio: 'ignore' });
          console.log(`Killed process ${pid} on port ${PORT}`);
        } catch (e) {
          console.log(`Failed to kill process ${pid}: ${e.message}`);
        }
      }
    }
  } else {
    // macOS/Linux: use lsof
    try {
      const output = execSync(`lsof -ti tcp:${PORT}`, {
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'pipe'],
      });

      const pids = output.trim().split('\n').filter(Boolean);
      if (pids.length === 0) {
        console.log(`Port ${PORT} is not in use. Nothing to kill.`);
        process.exit(0);
      }

      for (const pid of pids) {
        try {
          execSync(`kill -9 ${pid}`, { stdio: 'ignore' });
          console.log(`Killed process ${pid} on port ${PORT}`);
        } catch (e) {
          console.log(`Failed to kill process ${pid}: ${e.message}`);
        }
      }
    } catch (e) {
      // lsof returns non-zero when no process found
      console.log(`Port ${PORT} is not in use. Nothing to kill.`);
      process.exit(0);
    }
  }
} catch (e) {
  // netstat/findstr failed or no match
  console.log(`Port ${PORT} is not in use. Nothing to kill.`);
  process.exit(0);
}
