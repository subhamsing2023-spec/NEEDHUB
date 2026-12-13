require('dotenv').config();
const http = require('http');
const app = require('./src/app');
const connectDB = require('./src/config/db');
const initializeSocket = require('./src/socket');
const dns = require('dns');


dns.setServers(['8.8.8.8']);

const port = process.env.PORT || 5000;

connectDB()
  .then(() => {
    const server = http.createServer(app);
    initializeSocket(server, app);
    server.listen(port, () => console.log(`NEEDHUB server running on port ${port}`));
  })
  .catch((error) => {
    const errorType = error instanceof Error ? error.name : 'Unknown error';
    console.error(`Database connection failed (${errorType}). Check MongoDB configuration, network access, and TLS settings.`);
    process.exitCode = 1;
  });
