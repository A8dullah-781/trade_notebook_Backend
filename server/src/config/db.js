import pg from "pg"
const {Pool} = pg

//“What is a connection pool?” A cache of reusable database connections that avoids the cost of opening a new one for every request.

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DB_SSL === "true" ? { rejectUnauthorized: false } : false,
});

//“What happens when all connections are busy?” New queries wait in a queue until one is returned.

export default pool