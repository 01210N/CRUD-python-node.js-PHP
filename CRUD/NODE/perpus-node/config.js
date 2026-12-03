module.exports = {
  port: process.env.PORT || 3000,
  sessionSecret: process.env.SESSION_SECRET || 'ganti-dengan-kunci-rahasia',
  db: {
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || 'admin1234',
    database: process.env.DB_NAME || 'db_perpustakaan',
    waitForConnections: true,
    connectionLimit: 10
  }
};
