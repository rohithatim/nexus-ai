import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite({ extensions: { vector } });
try {
  await db.exec(readFileSync("db/001.sql", "utf8"));
  const [id, user, other] = Array.from({ length: 3 }, () =>
    crypto.randomUUID(),
  );
  await db.query(
    "insert into nexus.documents(id,owner_id,name,digest) values($1,$2,'Test','sample')",
    [id, user],
  );
  const v = JSON.stringify([1, ...Array(767).fill(0)]);
  const insert =
    "insert into nexus.pages values(gen_random_uuid(),$1,$2,1,'Meridian revenue','abc',$3)";
  await assert.rejects(db.query(insert, [other, id, v]), /foreign key/);
  await db.query(insert, [user, id, v]);
  const stmt =
    "select page from nexus.pages where owner_id=$1 and words @@ websearch_to_tsquery('english','revenue') order by embedding <=> $2::vector limit 1";
  assert.equal((await db.query(stmt, [user, v])).rows[0].page, 1);
  assert.equal((await db.query(stmt, [other, v])).rows.length, 0);
  await db.query("delete from nexus.documents where id=$1", [id]);
  assert.equal((await db.query("select id from nexus.pages")).rows.length, 0);
  console.log(
    "Passed migration, tenant FK, vector search, text search and cascade deletion.",
  );
} finally {
  await db.close();
}
