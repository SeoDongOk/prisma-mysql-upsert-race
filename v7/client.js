// Prisma 7.10.1（ドライバーアダプター）
const { PrismaClient, Prisma } = require('@prisma/client');
const { PrismaMariaDb } = require('@prisma/adapter-mariadb');

const adapter = new PrismaMariaDb({
  host: '127.0.0.1',
  port: 23306,
  user: 'root',
  password: 'pass',
  database: 'race',
  connectionLimit: 10,
  allowPublicKeyRetrieval: true,
});

module.exports = { prisma: new PrismaClient({ adapter, log: [{ emit: 'event', level: 'query' }] }), Prisma };
