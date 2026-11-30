module.exports = {
  apps: [
    {
      name: 'buildnest-review',
      script: 'src/server.js',
      cwd: '/var/www/buildnest-review',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '300M',
      env: {
        NODE_ENV: 'production',
        PORT: 3014
      }
    }
  ]
};
