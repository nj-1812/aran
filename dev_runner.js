import { spawn } from 'child_process';

console.log('[Dev Runner] Starting CareSync AI Full-Stack Environment...');

// Start FastAPI backend
const fastapi = spawn('uvicorn', ['backend.main:app', '--host', '127.0.0.1', '--port', '8000'], {
  stdio: 'inherit',
  shell: true
});

fastapi.on('error', (err) => {
  console.error('[Backend Error] Failed to start uvicorn:', err);
});

// Start Vite frontend
const vite = spawn('npx', ['vite', '--port=3000', '--host=0.0.0.0'], {
  stdio: 'inherit',
  shell: true
});

vite.on('error', (err) => {
  console.error('[Frontend Error] Failed to start Vite:', err);
});

process.on('SIGINT', () => {
  fastapi.kill();
  vite.kill();
  process.exit();
});
