import app from './app.js';
import { env } from './config/environment.js';
import { testConnection } from './config/database.js';

async function startServer() {
  try {
    await testConnection();
    app.listen(env.port, () => {
      console.log(`Server running on http://localhost:${env.port} (${env.nodeEnv})`);
    });
  } catch (error) {
    console.error('Failed to start server:', error.message);
    process.exit(1);
  }
}

startServer();
