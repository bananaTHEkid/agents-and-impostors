import { createServer } from 'http';
import app from './app';
import { initializeDatabase } from './dbInit';
import { setupSocket } from './socket';

export { app };

const PORT = process.env.PORT || 5001;
const HOST = process.env.SERVER_HOST || '0.0.0.0';

const server = createServer(app);

export const startServer = async (port: number = parseInt(PORT.toString())) => {
  await initializeDatabase();

  // Setup socket.io and handlers
  await setupSocket(server);

  return new Promise<void>((resolve) => {
    const portNumber = port;
    server.listen(portNumber, HOST, () => {
      console.log(`Server läuft auf ${HOST}:${portNumber}`);
      resolve();
    });
  });
};

export const stopServer = () => {
  server.close();
};