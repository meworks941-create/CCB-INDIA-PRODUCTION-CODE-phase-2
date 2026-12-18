import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const sql = fs.readFileSync(
  new URL("./20261218006600_f04_google_trends.sql", import.meta.url),
  "utf8",
);
const defs = sql
  .slice(sql.indexOf("create table"), sql.indexOf("alter table"))
  .replaceAll("create table", "create temporary table");
const bodies = sql.slice(
  sql.indexOf("create function"),
  sql.indexOf("revoke all on function"),
);
const exec = async (s) =>
  db.exec(
    s
      .replaceAll("ccb_private.", "pg_temp.")
      .replaceAll("security definer", "security invoker"),
  );
const q = async (s, ...a) => (await db.query("select " + s, a)).rows[0];
const val = async (s, ...a) => Object.values(await q(s, ...a))[0];
const g = "IN",
  owner = "11111111-1111-4111-a111-111111111111";
const item = (key, traffic = null) => ({
  key,
  title: key,
  traffic,
  published: null,
  sources: [],
});
const a = item("unit one"),
  b = item("unit two"),
  c = item("unit three");
const claim = async (region = g) => val("pg_temp.f04_claim($1,30,7)", region);
const finish = async (m, items, err = null, rt = null) =>
  val(
    "pg_temp.f04_finish($1,$2,$3,$4::jsonb,$5,$6)",
    m.geo,
    m.generation,
    m.token,
    items === null ? null : JSON.stringify(items),
    err,
    rt,
  );
const read = async (mode = "current", id = null, who = owner) =>
  val("pg_temp.f04_read($1,$2,$3,$4)", who, g, mode, id);
const tick = async () =>
  exec(
    "update pg_temp.trend_markets set attempted_at=now()-interval '1 hour',due_at=now()-interval '1 second'",
  );
const count = async () =>
  Number(await val("count(*) from pg_temp.trend_observations"));
const test = async () => {
  await exec(`create temporary table deployment_state as select true singleton,'internal_test' environment_key,true demo_access_enabled, false external_payments_enabled,false external_delivery_enabled,false instagram_publishing_enabled,false advertising_enabled;
create function pg_temp.p09_owner(p uuid) returns boolean language sql as $$select p='${owner}'::uuid$$;`);
  await exec(defs);
  await exec(bodies);
  assert.equal((await read()).state, "unavailable");
  await assert.rejects(
    read("current", null, "22222222-2222-4222-a222-222222222222"),
  );
  let m = await claim();
  assert(m);
  assert.equal(await claim("US"), null);
  assert.equal(await finish({ ...m, generation: "999" }, [a]), false);
  await assert.rejects(finish(m, []));
  await assert.rejects(finish(m, [a, a]));
  assert.equal(await count(), 0);
  await assert.rejects(
    finish(m, [{ ...a, sources: [{ url: "javascript:x", publisher: "x" }] }]),
  );
  assert(await finish(m, [a, b]));
  assert.equal(await finish(m, [a]), false);
  assert.equal(await count(), 2);
  const first = (await read()).items.find((t) => t.title === a.title);
  assert(first);
  await tick();
  m = await claim();
  assert(await finish(m, [b, a]));
  assert.equal(await count(), 2);
  a.sources = [{ url: "https://news.example/test", publisher: "Unit" }];
  await tick();
  m = await claim();
  assert(await finish(m, [a, b]));
  assert.equal(await count(), 2);
  a.traffic = "1200+";
  await tick();
  m = await claim();
  assert(await finish(m, [a, c]));
  assert.equal(await count(), 5);
  await tick();
  m = await claim();
  assert(await finish(m, [b]));
  assert.equal(await count(), 8);
  assert.equal((await read("library")).items.length, 3);
  assert.deepEqual(
    (await read("history", first.id)).items.map((x) => x.event),
    ["enter", "traffic", "leave"],
  );
  await tick();
  m = await claim();
  assert(await finish(m, null, "429"));
  await tick();
  assert.equal(await claim("US"), null);
  assert.equal(await count(), 8);
  await exec("update pg_temp.trend_markets set pause_until=null");
  m = await claim("US");
  assert(await finish(m, [a]));
  assert.equal((await read()).items.length, 1);
  await tick();
  m = await claim();
  await exec(
    "update pg_temp.trend_markets set lease_until=now()-interval '1 second' where lease_until is not null",
  );
  assert.equal(await finish(m, [a]), false);
  await tick();
  assert.equal(await claim(), null);
  await tick();
  let newm = await claim();
  assert(newm);
  assert.equal(await finish(m, [a]), false);
  assert(await finish(newm, [b]));
  await exec(
    "update pg_temp.trend_markets set success_at=now()-interval '2 hours'",
  );
  assert.equal((await read()).state, "stale");
  await exec(
    "update pg_temp.trend_markets set success_at=now()-interval '9 days'; update pg_temp.trend_topics set entered_at=entered_at-interval '9 days',changed_at=changed_at-interval '9 days',left_at=left_at-interval '9 days'; update pg_temp.trend_observations set observed_at=observed_at-interval '9 days'",
  );
  assert.equal((await read()).state, "unavailable");
  await val("pg_temp.f04_sweep('IN',7)");
  assert.equal(await count(), 1);
  assert.equal((await read("library")).items.length, 0);
  await exec(`update pg_temp.trend_markets set success_at=now() where geo='US'; insert into pg_temp.trend_topics(geo,topic_key,title,entered_at,changed_at,left_at)
select 'IN',i::text,'unit',now(),now(),now() from generate_series(1,4120) i;
insert into pg_temp.trend_observations(geo,topic_id,generation,observed_at,event_kind)
select 'US',id,i,now(),'traffic' from pg_temp.trend_topics cross join generate_series(100,16700) i where geo='US';`);
  await val("pg_temp.f04_sweep('IN',7)");
  await val("pg_temp.f04_sweep('US',7)");
  assert.equal((await read("library")).items.length, 4096);
  assert.equal(await count(), 16384);
  await exec("update pg_temp.deployment_state set demo_access_enabled=false");
  await assert.rejects(claim());
  console.log("OK: temporary relation / function logic");
};
try {
  await test();
} catch (e) {
  console.error(
    e.message,
    e.where,
    e.position,
    e.internalQuery,
    e.stack?.slice(0, 350),
  );
  process.exitCode = 1;
} finally {
  await db.close();
}
