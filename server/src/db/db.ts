import sqlite3 from "sqlite3";
import { open, Database } from "sqlite";

let dbInstance: Database | null = null;
let transactionQueue: Promise<void> = Promise.resolve();

/**
 * Initializes the database.
 * Uses an in-memory database if `useMemory` is true.
 */
export const initDB = async (useMemory = false) => {
    try {
        dbInstance = await open({
            filename: useMemory ? ":memory:" : "database.sqlite",
            driver: sqlite3.Database
        });

        // Test databases are isolated per run; persistent databases must retain
        // active lobbies so reconnects survive a server restart.
        if (useMemory) {
            await dbInstance.run("DROP TABLE IF EXISTS votes");
            await dbInstance.run("DROP TABLE IF EXISTS players");
            await dbInstance.run("DROP TABLE IF EXISTS lobbies");
            await dbInstance.run("DROP TABLE IF EXISTS rounds");
            await dbInstance.run("DROP TABLE IF EXISTS connection_sessions");
        }
        await dbInstance.run("PRAGMA foreign_keys = ON");

        // Create tables
        await dbInstance.run(`
            CREATE TABLE IF NOT EXISTS lobbies (
                id TEXT PRIMARY KEY,
                lobby_code TEXT UNIQUE,
                status TEXT CHECK(status IN ('waiting', 'playing', 'completed')),
                phase TEXT CHECK(phase IN ('waiting', 'team_assignment', 'operation_assignment', 'voting', 'completed')),
                current_round INTEGER DEFAULT 1,
                total_rounds INTEGER DEFAULT 1,
                host_username TEXT
            )
        `);

        // Upgrade databases created before host ownership was introduced.
        const lobbyColumns = await dbInstance.all("PRAGMA table_info(lobbies)");
        if (!lobbyColumns.some((column: { name: string }) => column.name === 'host_username')) {
            await dbInstance.run("ALTER TABLE lobbies ADD COLUMN host_username TEXT");
        }

        await dbInstance.run(`
            CREATE TABLE IF NOT EXISTS rounds (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                lobby_id TEXT,
                round_number INTEGER,
                winner TEXT,
                completed BOOLEAN DEFAULT 0,
                FOREIGN KEY (lobby_id) REFERENCES lobbies(id)
            )
        `);

        await dbInstance.run(`
            CREATE TABLE IF NOT EXISTS players (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT,
                lobby_id TEXT,
                team TEXT,
                operation TEXT,
                operation_info TEXT,
                eliminated INTEGER DEFAULT 0,
                win_status TEXT,
                operation_assigned INTEGER DEFAULT 0,   -- NEW: Has the player received their assignment?
                operation_accepted INTEGER DEFAULT 0,   -- NEW: Has the player accepted their assignment?
                FOREIGN KEY (lobby_id) REFERENCES lobbies(id)
            )
        `);

        await dbInstance.run(`
            CREATE TABLE IF NOT EXISTS votes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                lobby_id TEXT,
                voter TEXT,
                target TEXT,
                round_number INTEGER,
                timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (lobby_id) REFERENCES lobbies(id)
            )
        `);

        await dbInstance.run(`
            CREATE TABLE IF NOT EXISTS connection_sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                socket_id TEXT UNIQUE,
                username TEXT,
                lobby_id TEXT,
                lobby_code TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                last_heartbeat DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (lobby_id) REFERENCES lobbies(id)
            )
        `);

        // BOLT PERFORMANCE OPTIMIZATION:
        // Add indexes on frequently queried foreign keys and lookup columns (lobby_id, username, target)
        // to convert O(N) table scans into O(log N) index lookups on database operations.
        await dbInstance.run("CREATE INDEX IF NOT EXISTS idx_players_lobby_id ON players(lobby_id)");
        await dbInstance.run("CREATE INDEX IF NOT EXISTS idx_players_lobby_username ON players(lobby_id, username)");
        await dbInstance.run("CREATE INDEX IF NOT EXISTS idx_votes_lobby_round ON votes(lobby_id, round_number)");
        await dbInstance.run("CREATE INDEX IF NOT EXISTS idx_votes_lobby_target ON votes(lobby_id, target)");
        await dbInstance.run("CREATE INDEX IF NOT EXISTS idx_sessions_username ON connection_sessions(username)");

        console.log("Datenbank erfolgreich initialisiert");
        return dbInstance;
    } catch (error) {
        console.error("Fehler beim Initialisieren der Datenbank:", error);
        throw error;
    }
};

/**
 * Gets the database instance.
 */
export const getDB = () => {
    if (!dbInstance) {
        throw new Error("Database not initialized. Call initDB() first.");
    }
    return dbInstance;
};

/**
 * Executes a transaction - ensures atomic operations
 * @param callback - Async function containing database operations
 * @returns Result of the callback or null if transaction fails
 */
export const withTransaction = async <T>(
    callback: (db: Database) => Promise<T>
): Promise<T | null> => {
    const db = getDB();
    let release!: () => void;
    const queued = new Promise<void>((resolve) => {
        release = resolve;
    });
    const previous = transactionQueue;
    transactionQueue = previous.then(() => queued);

    await previous;
    try {
        await db.exec("BEGIN TRANSACTION");
        const result = await callback(db);
        await db.exec("COMMIT");
        return result;
    } catch (error) {
        try {
            await db.exec("ROLLBACK");
        } catch (rollbackError) {
            console.error("Transaktion konnte nicht zurückgesetzt werden:", rollbackError);
        }
        console.error("Transaktion fehlgeschlagen, wird zurückgesetzt:", error);
        throw error;
    } finally {
        release();
    }
};