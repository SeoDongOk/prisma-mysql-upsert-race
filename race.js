// 行がない状態から、同じキーで upsert を同時に呼び、P2002 が何回出るかを数える。
// 使い方: node race.js [plain|ignore|retry] [rounds] [concurrency]
//   Prisma 7 で試すとき: CLIENT=./v7/client node race.js ...
//   発行される SQL を見るとき: LOG_SQL=1 node race.js plain 1 1
const path = require('path');
const { prisma, Prisma } = require(path.resolve(process.env.CLIENT ?? './client'));

const [mode = 'plain', rounds = '200', concurrency = '2'] = process.argv.slice(2);

if (process.env.LOG_SQL) {
  prisma.$on('query', (e) => console.log(e.query));
}

const isUniqueViolation = (e) =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';

function upsertInstallLog(userId, packageName) {
  return prisma.installLog.upsert({
    where: { userId_packageName: { userId, packageName } },
    update: { packageName }, // 実際のコードと同じく、同じ値で更新（updated_at だけが変わる）
    create: { userId, packageName },
  });
}

// 案1: P2002 を無視する。行はもう別のリクエストが作っている。
async function upsertIgnoringRace(userId, packageName) {
  try {
    await upsertInstallLog(userId, packageName);
  } catch (e) {
    if (!isUniqueViolation(e)) throw e;
  }
}

// 案2: P2002 なら一度だけやり直す。2回目は行が見えるので UPDATE 側に進む。
async function upsertRetryingOnce(userId, packageName) {
  try {
    await upsertInstallLog(userId, packageName);
  } catch (e) {
    if (!isUniqueViolation(e)) throw e;
    await upsertInstallLog(userId, packageName);
  }
}

const strategies = { plain: upsertInstallLog, ignore: upsertIgnoringRace, retry: upsertRetryingOnce };

async function main() {
  const run = strategies[mode];
  if (!run) throw new Error(`unknown mode: ${mode}`);

  // 実行ごとに新しいキーを使う。deleteMany で消した直後の同じキーは削除マーク付きの行として残り、
  // それに対するロックが絡んだデッドロック（P2034）が混ざった（logs/deadlock-reused-key.txt）。
  // ここで調べたいのは「新しいキーへの同時 upsert」なので、条件を絞る。
  const runId = Date.now().toString(36);
  const errors = {};
  for (let i = 0; i < Number(rounds); i++) {
    const userId = `${runId}-${i}`; // 行がない状態から同時に upsert
    const results = await Promise.allSettled(
      Array.from({ length: Number(concurrency) }, () => run(userId, 'com.example.app')),
    );
    for (const r of results) {
      if (r.status === 'rejected') {
        const key = r.reason?.code ?? r.reason?.name ?? 'unknown';
        errors[key] = (errors[key] ?? 0) + 1;
      }
    }
  }
  const rows = await prisma.installLog.count({ where: { userId: { startsWith: `${runId}-` } } });
  console.log(JSON.stringify({ prisma: Prisma.prismaVersion.client, mode, rounds: Number(rounds), concurrency: Number(concurrency), errors, rows }));
}

main().finally(() => prisma.$disconnect());
