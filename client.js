// Prisma 4.16.2（Rust クエリエンジン）
const { PrismaClient, Prisma } = require('@prisma/client');

module.exports = { prisma: new PrismaClient({ log: [{ emit: 'event', level: 'query' }] }), Prisma };
