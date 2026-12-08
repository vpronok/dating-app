module.exports = {
  apps: [
    {
      name: "spark-web",
      cwd: "/var/www/spark",
      script: "npm",
      args: "run start -- --hostname 127.0.0.1 --port 3000",
      exec_mode: "fork",
      instances: 1,
      autorestart: true,
      max_memory_restart: "900M",
      env: {
        NODE_ENV: "production",
        PORT: 3000,
      },
      out_file: "/var/log/spark/web-out.log",
      error_file: "/var/log/spark/web-error.log",
      merge_logs: true,
      time: true,
    },
    {
      name: "spark-socket",
      cwd: "/var/www/spark/socket-server",
      script: "index.js",
      exec_mode: "fork",
      instances: 1,
      autorestart: true,
      max_memory_restart: "512M",
      env: {
        NODE_ENV: "production",
        PORT: 4000,
      },
      out_file: "/var/log/spark/socket-out.log",
      error_file: "/var/log/spark/socket-error.log",
      merge_logs: true,
      time: true,
    },
  ],
}
