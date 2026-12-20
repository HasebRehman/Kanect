import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {testDatabase} from "./helpers/oauth-db.ts";
test("calendar action storage is idempotent and never exposed to signed-in users",async()=>{
 const {db}=await testDatabase();
 try{
  await db.exec(await readFile(new URL("../supabase/migrations/202612200010_ai_app_sharing.sql",import.meta.url),"utf8"));
  const migration=await readFile(new URL("../supabase/migrations/202612200011_calendar_actions.sql",import.meta.url),"utf8");
  await db.exec(migration);await db.exec(migration);
  await db.exec("set role authenticated");
  await assert.rejects(db.query("select * from calendar_actions"),/permission denied/);
 }finally{await db.close();}
});
