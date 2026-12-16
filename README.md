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
node race.js ignore 200 10                   # P2002 を無視
node race.js retry 200 10                    # P2002 なら 1 回やり直す
CLIENT=./v7/client node race.js plain 200 10 # Prisma 7.10.1
LOG_SQL=1 node race.js plain 1 1             # 発行される SQL を表示
```

モード: `plain`（そのまま）/ `ignore`（P2002 を無視）/ `retry`（P2002 なら 1 回だけやり直す）

## 結果（MySQL 8.0、Docker、2026-12-16）

1 ラウンド = 新しいキーに同時 N 回 upsert。200 ラウンド実行。数値は**呼び出し元に返ったエラーの件数**です（`ignore`・`retry` が内部で受けた P2002 は数えていません）。

| Prisma | 同時 | 呼び出し数 | plain | ignore | retry |
|---|---|---|---|---|---|
| 4.16.2 | 2 | 400 | P2002 200 | 0 | 0 |
| 7.10.1 | 2 | 400 | P2002 200 | 0 | 0 |
| 4.16.2 | 10（3 回） | 2,000 | P2002 1,800 | 0 | 0 |
| 7.10.1 | 10（3 回） | 2,000 | P2002 1,793〜1,794 | 0 | 0 |

各実行で追加された行は、どのモードでも 200 件（キーごとに 1 件）でした。`Promise.allSettled` は同時に呼び出すだけなので、件数は環境によって変わります。

`logs/` に、実際に出た SQL（`sql-*.txt`）と、キーを使い回していたときのデッドロック記録（`deadlock-reused-key.txt`）を置いています。
