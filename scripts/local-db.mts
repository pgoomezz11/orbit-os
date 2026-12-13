/**
 * Local development database: an embedded Postgres (PGlite) exposed on
 * port 5433, persisted in ./.localdb. Lets you run the whole app without a
 * Supabase account:  npm run db:local  then  DATABASE_URL=postgres://postgres@127.0.0.1:5433/postgres
 */
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const db = await PGlite.create("./.localdb");
const server = new PGLiteSocketServer({ db, port: 5433, host: "127.0.0.1", maxConnections: 20 });
await server.start();
console.log("Local Postgres (PGlite) on postgres://postgres@127.0.0.1:5433/postgres");
