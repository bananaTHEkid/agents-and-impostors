/** Erlaubte Adressen der Webseite, über CLIENT_ORIGIN kommagetrennt einstellbar. */
export const allowedOrigins = process.env.CLIENT_ORIGIN
  ? process.env.CLIENT_ORIGIN.split(',').map(origin => origin.trim())
  : [
      'http://localhost:5173',
      'http://127.0.0.1:5173',
      'http://localhost:3000',
      'http://localhost:5000',
    ];
