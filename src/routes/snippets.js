import { Hono } from "hono";
import db, { saveDb } from "../db/database.js";

const snippets = new Hono();

// ─── Helper: convert sql.js result to array of objects ────
function toRows(results) {
    if (!results.length) return [];
    const { columns, values } = results[0];
    return values.map(row =>
        Object.fromEntries(columns.map((col, i) => [col, row[i]]))
    );
}

// ─── Helper: parse tags in a row ──────────────────────────
function parseRow(row) {
    return { ...row, tags: JSON.parse(row.tags) };
}

// ─── GET /snippets ─────────────────────────────────────────
snippets.get("/", c => {
    const { search, lang } = c.req.query();

    let results;

    if (search && lang) {
        results = db.exec(
            `SELECT * FROM snippets
       WHERE (title LIKE $s OR description LIKE $s OR tags LIKE $s)
       AND language = $lang
       ORDER BY created_at DESC`,
            { $s: `%${search}%`, $lang: lang }
        );
    } else if (search) {
        results = db.exec(
            `SELECT * FROM snippets
       WHERE title LIKE $s OR description LIKE $s OR tags LIKE $s
       ORDER BY created_at DESC`,
            { $s: `%${search}%` }
        );
    } else if (lang) {
        results = db.exec(
            `SELECT * FROM snippets WHERE language = $lang ORDER BY created_at DESC`,
            { $lang: lang }
        );
    } else {
        results = db.exec(`SELECT * FROM snippets ORDER BY created_at DESC`);
    }

    const rows = toRows(results).map(parseRow);
    return c.json({ success: true, data: rows });
});

// ─── GET /snippets/:id ─────────────────────────────────────
snippets.get("/:id", c => {
    const id = Number(c.req.param("id"));
    const results = db.exec(`SELECT * FROM snippets WHERE id = $id`, {
        $id: id
    });
    const rows = toRows(results);

    if (!rows.length) {
        return c.json({ success: false, error: "Snippet not found" }, 404);
    }

    return c.json({ success: true, data: parseRow(rows[0]) });
});

// ─── POST /snippets ────────────────────────────────────────
snippets.post("/", async c => {
    const body = await c.req.json();
    const {
        title,
        code,
        language = "plaintext",
        tags = [],
        description = ""
    } = body;

    if (!title?.trim())
        return c.json({ success: false, error: "Title is required" }, 400);
    if (!code?.trim())
        return c.json({ success: false, error: "Code is required" }, 400);

    db.run(
        `INSERT INTO snippets (title, code, language, tags, description)
     VALUES ($title, $code, $lang, $tags, $desc)`,
        {
            $title: title.trim(),
            $code: code.trim(),
            $lang: language,
            $tags: JSON.stringify(tags),
            $desc: description.trim()
        }
    );

    // Get the inserted row
    const results = db.exec(
        `SELECT * FROM snippets WHERE id = last_insert_rowid()`
    );
    const newRow = parseRow(toRows(results)[0]);

    saveDb(); // persist to disk
    return c.json({ success: true, data: newRow }, 201);
});

// ─── PATCH /snippets/:id ───────────────────────────────────
snippets.patch("/:id", async c => {
    const id = Number(c.req.param("id"));
    const body = await c.req.json();

    const existing = toRows(
        db.exec(`SELECT * FROM snippets WHERE id = $id`, { $id: id })
    );

    if (!existing.length) {
        return c.json({ success: false, error: "Snippet not found" }, 404);
    }

    const current = existing[0];

    db.run(
        `UPDATE snippets
     SET title = $title, code = $code, language = $lang,
         tags = $tags, description = $desc,
         updated_at = datetime('now')
     WHERE id = $id`,
        {
            $title: body.title ?? current.title,
            $code: body.code ?? current.code,
            $lang: body.language ?? current.language,
            $tags: body.tags ? JSON.stringify(body.tags) : current.tags,
            $desc: body.description ?? current.description,
            $id: id
        }
    );

    const updated = parseRow(
        toRows(db.exec(`SELECT * FROM snippets WHERE id = $id`, { $id: id }))[0]
    );

    saveDb();
    return c.json({ success: true, data: updated });
});

// ─── DELETE /snippets/:id ──────────────────────────────────
snippets.delete("/:id", c => {
    const id = Number(c.req.param("id"));
    const existing = toRows(
        db.exec(`SELECT * FROM snippets WHERE id = $id`, { $id: id })
    );

    if (!existing.length) {
        return c.json({ success: false, error: "Snippet not found" }, 404);
    }

    db.run(`DELETE FROM snippets WHERE id = $id`, { $id: id });

    saveDb();
    return c.json({ success: true, message: "Snippet deleted" });
});

export default snippets;
