import pg from "pg";
const url = process.env.DATABASE_URL; // hosting par ek hi variable
export const db = new pg.Pool(url ? { connectionString: url } : {}); // PGHOST, PGPASSWORD wagairah .env se
