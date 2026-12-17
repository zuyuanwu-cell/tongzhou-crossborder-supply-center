module.exports = {
  apps: [{
    name: "tongzhou-collector-watch",
    script: "server/collector-watch.js",
    cwd: __dirname,
    instances: 1,
    restart_delay: 5000,
    env: { NODE_ENV: "production", TZ_COLLECTOR_WATCH: "1" },
  }],
};
