#!/usr/bin/env node
/**
 * Frees a TCP port before starting dev servers.
 * Usage: node scripts/free-port.mjs [port]
 */
import { execSync } from 'child_process';

const port = process.argv[2] ?? '4000';

function freePortWin32(p) {
  try {
    const out = execSync(`netstat -ano | findstr :${p}`, { encoding: 'utf8' });
    const pids = [
      ...new Set(
        out
          .split('\n')
          .map((line) => line.trim().split(/\s+/).pop())
          .filter((id) => /^\d+$/.test(id))
      ),
    ];
    for (const pid of pids) {
      try {
        execSync(`taskkill /PID ${pid} /F`, { stdio: 'ignore' });
        console.log(`[free-port] Freed port ${p} (PID ${pid})`);
      } catch {
        /* process may have already exited */
      }
    }
  } catch {
    /* port not in use */
  }
}

function freePortUnix(p) {
  try {
    const out = execSync(`lsof -ti :${p}`, { encoding: 'utf8' }).trim();
    if (!out) return;
    for (const pid of out.split('\n')) {
      try {
        execSync(`kill -9 ${pid}`, { stdio: 'ignore' });
        console.log(`[free-port] Freed port ${p} (PID ${pid})`);
      } catch {
        /* ignore */
      }
    }
  } catch {
    /* port not in use */
  }
}

if (process.platform === 'win32') {
  freePortWin32(port);
} else {
  freePortUnix(port);
}
