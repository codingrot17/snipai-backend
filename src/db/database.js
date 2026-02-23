import initSqlJs from "sql.js";
import { readFileSync, writeFileSync, existsSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DB_PATH = join(__dirname, "../../snipai.db");

// Load sql.js wasm and init DB
const SQL = await initSqlJs();

// Load existing DB file or create fresh
let db;
if (existsSync(DB_PATH)) {
    const fileBuffer = readFileSync(DB_PATH);
    db = new SQL.Database(fileBuffer);
} else {
    db = new SQL.Database();
}

// Create table if not exists
db.run(`
  CREATE TABLE IF NOT EXISTS snippets (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    title       TEXT NOT NULL,
    code        TEXT NOT NULL,
    language    TEXT NOT NULL DEFAULT 'plaintext',
    tags        TEXT NOT NULL DEFAULT '[]',
    description TEXT DEFAULT '',
    created_at  TEXT DEFAULT (datetime('now')),
    updated_at  TEXT DEFAULT (datetime('now'))
  )
`);

// Persist DB to disk after every write
export function saveDb() {
    const data = db.export();
    writeFileSync(DB_PATH, Buffer.from(data));
}

export default db;
