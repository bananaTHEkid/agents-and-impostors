import sqlite3 from "sqlite3";
import { open, Database } from "sqlite";
import { GameError } from "../game-logic/types";

let dbInstance: Database | null = null;
let transactionQueue: Promise<unknown> = Promise.resolve();

/**
 * Initializes the database.
 * Uses an in-memory database if `useMemory` is true.
 */
export const initDB = async (useMemory = false) => {
    try {
        const db = await open({
            filename: useMemory ? ":memory:" : "database.sqlite",
            driver: sqlite3.Database
        });
        await dropOutdatedTables(db);
        await db.run("PRAGMA foreign_keys = ON");

        await db.run(`
            CREATE TABLE IF NOT EXISTS lobbies (
                id TEXT PRIMARY KEY,
                lobby_code TEXT UNIQUE,
                status TEXT CHECK(status IN ('waiting', 'playing', 'completed')),
                phase TEXT CHECK(phase IN ('waiting', 'team_assignment', 'operation_assignment', 'voting', 'completed')),
                host_username TEXT,
                results TEXT
            )
        `);
        await db.run(`
            CREATE TABLE IF NOT EXISTS players (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT,
                lobby_id TEXT,
                team TEXT DEFAULT '',
                operation TEXT,
                operation_info TEXT,
                operation_accepted INTEGER DEFAULT 0,
                absent INTEGER DEFAULT 0,
                FOREIGN KEY (lobby_id) REFERENCES lobbies(id)
            )
        `);
        await db.run(`
            CREATE TABLE IF NOT EXISTS votes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                lobby_id TEXT,
                voter TEXT,
                target TEXT,
                FOREIGN KEY (lobby_id) REFERENCES lobbies(id)
            )
        `);

        dbInstance = db;
        console.log("Datenbank erfolgreich initialisiert");
        return db;
    } catch (error) {
        console.error("Fehler beim Initialisieren der Datenbank:", error);
        throw error;
    }
};

/**
 * The database only holds lobbies that are open right now. Lobbies written by
 * an earlier version cannot be continued, so their tables are recreated.
 */
async function dropOutdatedTables(db: Database) {
    const columns: Array<{ name: string }> = await db.all("PRAGMA table_info(players)");
    if (!columns.length || columns.some(({ name }) => name === "absent")) return;
    for (const table of ["connection_sessions", "votes", "rounds", "players", "lobbies"]) {
        await db.run(`DROP TABLE IF EXISTS ${table}`);
    }
}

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
 * Runs the callback in a transaction. Callbacks run strictly one after another,
 * so two players acting at the same moment cannot overtake each other.
 * Do not nest calls: the inner one would wait for the outer one forever.
 */
export const withTransaction = <T>(callback: (db: Database) => Promise<T>): Promise<T> => {
    const run = async () => {
        const db = getDB();
        await db.exec("BEGIN TRANSACTION");
        try {
            const result = await callback(db);
            await db.exec("COMMIT");
            return result;
        } catch (error) {
            await db.exec("ROLLBACK");
            if (!(error instanceof GameError)) console.error("Transaktion fehlgeschlagen, wird zurückgesetzt:", error);
            throw error;
        }
    };
    const result = transactionQueue.then(run);
    transactionQueue = result.catch(() => undefined);
    return result;
};
