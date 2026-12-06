const fs = require('node:fs');
const path = require('node:path');
const initializeSqlJs = require('sql.js');

const defaultDatabasePath = path.join(__dirname, '..', 'data', 'lrental.sqlite');
const databasePath = process.env.LAND_RENTAL_DB || defaultDatabasePath;
fs.mkdirSync(path.dirname(databasePath), { recursive: true });
let sqlite;
let sqlEngine;

const schema = `
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('user', 'admin')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS listings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    location TEXT NOT NULL,
    area_acres REAL NOT NULL,
    monthly_price REAL NOT NULL,
    land_use TEXT NOT NULL,
    description TEXT NOT NULL,
    amenities TEXT NOT NULL DEFAULT '',
    gallery_images TEXT NOT NULL DEFAULT '[]',
    image_url TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'available' CHECK(status IN ('available', 'leased')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS favorites (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, listing_id)
  );
  CREATE TABLE IF NOT EXISTS inquiries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new', 'reviewed', 'closed')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS site_visits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    scheduled_at TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'requested' CHECK(status IN ('requested', 'confirmed', 'cancelled', 'completed', 'declined')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS conversations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    renter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (listing_id, renter_id)
  );
  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`;

const initialListings = [
  {
    title: 'Riverside growing fields',
    location: 'Nashik, Maharashtra',
    area_acres: 4.5,
    monthly_price: 18000,
    land_use: 'Agriculture',
    description: 'Fertile, level soil with a year-round water source and easy road access. A thoughtful fit for seasonal crops or a small organic farm.',
    image_url: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1200&q=85',
  },
  {
    title: 'Orchard land with a view',
    location: 'Coorg, Karnataka',
    area_acres: 2.2,
    monthly_price: 24000,
    land_use: 'Orchard',
    description: 'A quiet hillside plot among mature trees, with gentle slopes, a shared access track and space to develop a small orchard.',
    image_url: 'https://images.unsplash.com/photo-1472396961693-142e6e269027?auto=format&fit=crop&w=1200&q=85',
  },
  {
    title: 'Open ground for your next idea',
    location: 'Pune, Maharashtra',
    area_acres: 1.8,
    monthly_price: 32000,
    land_use: 'Commercial',
    description: 'Well-connected open land near the city edge. Suitable for a nursery, storage, parking or other permitted commercial use.',
    image_url: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1200&q=85&sat=-35',
  },
  {
    title: 'Jaipur farmland for lease',
    location: 'Jaipur, Rajasthan',
    area_acres: 3.1,
    monthly_price: 14500,
    land_use: 'Agriculture',
    description: 'Sunlit, spacious land with a practical boundary and nearby village access. Ideal for a careful start on your farming plans.',
    image_url: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1200&q=85&blur=1',
  },
];

function persist() {
  fs.writeFileSync(databasePath, Buffer.from(sqlite.export()));
}

function bind(statement, params) {
  if (params.length === 1 && params[0] && typeof params[0] === 'object' && !Array.isArray(params[0])) {
    statement.bind(params[0]);
  } else {
    statement.bind(params);
  }
}

const db = {
  async initialize() {
    sqlEngine = await initializeSqlJs({
      locateFile: (file) => require.resolve(`sql.js/dist/${file}`),
    });
    const bytes = fs.existsSync(databasePath) ? fs.readFileSync(databasePath) : null;
    sqlite = bytes ? new sqlEngine.Database(bytes) : new sqlEngine.Database();
    sqlite.run('PRAGMA foreign_keys = ON');
    sqlite.run(schema);
    ensureColumn('users', 'phone', "TEXT NOT NULL DEFAULT ''");
    ensureColumn('users', 'city', "TEXT NOT NULL DEFAULT ''");
    ensureColumn('users', 'bio', "TEXT NOT NULL DEFAULT ''");
    ensureColumn('users', 'share_name', 'INTEGER NOT NULL DEFAULT 0');
    ensureColumn('users', 'share_phone', 'INTEGER NOT NULL DEFAULT 0');
    ensureColumn('users', 'share_city', 'INTEGER NOT NULL DEFAULT 0');
    ensureColumn('users', 'share_bio', 'INTEGER NOT NULL DEFAULT 0');
    ensureColumn('listings', 'benefits', "TEXT NOT NULL DEFAULT ''");
    ensureColumn('listings', 'amenities', "TEXT NOT NULL DEFAULT ''");
    ensureColumn('listings', 'gallery_images', "TEXT NOT NULL DEFAULT '[]'");
    ensureColumn('listings', 'owner_name', "TEXT NOT NULL DEFAULT ''");
    ensureColumn('listings', 'owner_email', "TEXT NOT NULL DEFAULT ''");

    const countResult = sqlite.exec('SELECT COUNT(*) AS count FROM listings');
    const count = countResult[0]?.values[0][0] || 0;
    if (count === 0) {
      const insert = sqlite.prepare(`
        INSERT INTO listings (title, location, area_acres, monthly_price, land_use, description, image_url)
        VALUES ($title, $location, $area_acres, $monthly_price, $land_use, $description, $image_url)
      `);
      for (const listing of initialListings) {
        insert.run({
          $title: listing.title,
          $location: listing.location,
          $area_acres: listing.area_acres,
          $monthly_price: listing.monthly_price,
          $land_use: listing.land_use,
          $description: listing.description,
          $image_url: listing.image_url,
        });
      }
      insert.free();
    }
    sqlite.run("UPDATE listings SET title = 'Jaipur farmland for lease' WHERE title = 'A little room to grow'");
    persist();
  },
  exec(sql) {
    sqlite.run(sql);
    persist();
  },
  prepare(sql) {
    return {
      get(...params) {
        const statement = sqlite.prepare(sql);
        bind(statement, params);
        const result = statement.step() ? statement.getAsObject() : undefined;
        statement.free();
        return result;
      },
      all(...params) {
        const statement = sqlite.prepare(sql);
        bind(statement, params);
        const rows = [];
        while (statement.step()) rows.push(statement.getAsObject());
        statement.free();
        return rows;
      },
      run(...params) {
        const statement = sqlite.prepare(sql);
        bind(statement, params);
        statement.step();
        statement.free();
        const changes = sqlite.getRowsModified();
        const resultRows = sqlite.exec('SELECT last_insert_rowid() AS id');
        const lastInsertRowid = resultRows[0]?.values[0][0] || 0;
        persist();
        return { changes, lastInsertRowid };
      },
    };
  },
  transaction(callback) {
    return (...args) => {
      sqlite.run('BEGIN');
      try {
        const result = callback(...args);
        sqlite.run('COMMIT');
        persist();
        return result;
      } catch (error) {
        sqlite.run('ROLLBACK');
        throw error;
      }
    };
  },
};

function ensureColumn(table, column, definition) {
  const columns = sqlite.prepare(`PRAGMA table_info(${table})`);
  const exists = [];
  while (columns.step()) exists.push(columns.getAsObject().name);
  columns.free();
  if (!exists.includes(column)) sqlite.run(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

module.exports = db;
