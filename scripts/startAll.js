const { spawn } = require('child_process');

const processes = [
  'src/server.js',
  'src/consumers/notification-service.js',
  'src/consumers/audit-service.js',
];

const children = processes.map((file) => spawn(process.execPath, [file], { stdio: 'inherit' }));

const stop = () => children.forEach((c) => c.kill());
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
children.forEach((c) => c.on('exit', (code) => { if (code) stop(); }));