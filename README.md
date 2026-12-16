# prisma-mysql-upsert-race

Prisma の `upsert` を MySQL で同じキーに対して同時に呼ぶと、`P2002`（Unique constraint failed）になることを再現するリポジトリです。
Reproduces `P2002` from concurrent Prisma `upsert` calls on the same key with MySQL.

- Prisma 4.16.2（ルート）と 7.10.1（`v7/`）の両方で試せます
- テーブルは `sql/schema.sql` の 1 つだけ。データはすべて架空です

## 動かし方

```sh
docker run -d --name upsert-race-db -e MYSQL_ROOT_PASSWORD=pass -e MYSQL_DATABASE=race -p 23306:3306 mysql:8.0
docker exec -i upsert-race-db mysql -uroot -ppass race < sql/schema.sql

echo 'DATABASE_URL="mysql://root:pass@127.0.0.1:23306/race"' > .env
npm install && npx prisma generate
(cd v7 && npm install && npx prisma generate)

node race.js plain 200 10                    # Prisma 4.16.2
CLIENT=./v7/client node race.js plain 200 10 # Prisma 7.10.1
LOG_SQL=1 node race.js plain 1 1             # 発行される SQL を表示
```

モード: `plain`（そのまま）/ `ignore`（P2002 を無視）/ `retry`（P2002 なら 1 回だけやり直す）

## 結果（MySQL 8.0、200 ラウンド × 同時 10 リクエスト、各 3 回）

| Prisma | plain | ignore | retry |
|---|---|---|---|
| 4.16.2 | P2002 1,800 / 1,800 | 0 | 0 |
| 7.10.1 | P2002 1,793〜1,794 | 0 | 0 |

どのモードでも最終的な行数は 200（キーごとに 1 行）でした。
