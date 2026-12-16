require('dotenv').config();
const http = require('http');
const app = require('./src/app');
const connectDB = require('./src/config/db');
const initializeSocket = require('./src/socket');

const port = process.env.PORT || 5000;

connectDB()
  .then(() => {
    const server = http.createServer(app);
    initializeSocket(server, app);
    server.listen(port, () => console.log(`NEEDHUB server running on port ${port}`));
  })
  .catch((error) => {
    console.error('Database connection failed:', error.message);
    process.exit(1);
  });
