import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

export interface ProfileRecord {
  id: string;
  createdAt: string;
}

export interface StoredRatingRecord {
  id: number;
  profileId: string;
  movieId: number;
  rating: number;
  createdAt: string;
}

export class MovieGraphDatabase {
  private readonly db: DatabaseSync;

  constructor(dbPath: string) {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS profiles (
        id TEXT PRIMARY KEY,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS user_ratings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        profile_id TEXT NOT NULL,
        movie_id INTEGER NOT NULL,
        rating REAL NOT NULL,
        created_at TEXT NOT NULL,
        UNIQUE(profile_id, movie_id),
        FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS user_preferences (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        profile_id TEXT NOT NULL UNIQUE,
        preferred_genres TEXT NOT NULL,
        FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS recently_explored (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        profile_id TEXT NOT NULL,
        movie_id INTEGER NOT NULL,
        explored_at TEXT NOT NULL,
        UNIQUE(profile_id, movie_id),
        FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE
      );
    `);
  }

  public createProfile(requestedId?: string): ProfileRecord {
    const id =
      requestedId && /^[a-zA-Z0-9_-]{8,64}$/.test(requestedId)
        ? requestedId
        : crypto.randomUUID();

    const existing = this.db
      .prepare('SELECT id, created_at FROM profiles WHERE id = ?')
      .get(id) as { id: string; created_at: string } | undefined;

    if (existing) {
      return { id: existing.id, createdAt: existing.created_at };
    }

    const createdAt = new Date().toISOString();
    this.db
      .prepare('INSERT INTO profiles (id, created_at) VALUES (?, ?)')
      .run(id, createdAt);
    return { id, createdAt };
  }

  public ensureProfileExists(profileId: string): ProfileRecord {
    const existing = this.db
      .prepare('SELECT id, created_at FROM profiles WHERE id = ?')
      .get(profileId) as { id: string; created_at: string } | undefined;
    if (existing) {
      return { id: existing.id, createdAt: existing.created_at };
    }
    return this.createProfile(profileId);
  }

  public getRatings(profileId: string): StoredRatingRecord[] {
    const rows = this.db
      .prepare(
        'SELECT id, profile_id, movie_id, rating, created_at FROM user_ratings WHERE profile_id = ? ORDER BY created_at DESC'
      )
      .all(profileId) as Array<{
      id: number;
      profile_id: string;
      movie_id: number;
      rating: number;
      created_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      profileId: r.profile_id,
      movieId: r.movie_id,
      rating: r.rating,
      createdAt: r.created_at,
    }));
  }

  public upsertRatings(
    profileId: string,
    items: Array<{ movieId: number; rating: number }>,
    preferredGenres?: string[]
  ): StoredRatingRecord[] {
    this.ensureProfileExists(profileId);
    const now = new Date().toISOString();

    const stmt = this.db.prepare(`
      INSERT INTO user_ratings (profile_id, movie_id, rating, created_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(profile_id, movie_id) DO UPDATE SET
        rating = excluded.rating,
        created_at = excluded.created_at
    `);

    this.db.exec('BEGIN');
    try {
      for (const item of items) {
        stmt.run(profileId, item.movieId, item.rating, now);
      }

      if (preferredGenres) {
        this.db
          .prepare(`
            INSERT INTO user_preferences (profile_id, preferred_genres)
            VALUES (?, ?)
            ON CONFLICT(profile_id) DO UPDATE SET preferred_genres = excluded.preferred_genres
          `)
          .run(profileId, JSON.stringify(preferredGenres));
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return this.getRatings(profileId);
  }

  public deleteRating(profileId: string, movieId: number): void {
    this.db
      .prepare('DELETE FROM user_ratings WHERE profile_id = ? AND movie_id = ?')
      .run(profileId, movieId);
  }

  public recordExplored(profileId: string, movieId: number): void {
    this.ensureProfileExists(profileId);
    const now = new Date().toISOString();
    this.db
      .prepare(`
        INSERT INTO recently_explored (profile_id, movie_id, explored_at)
        VALUES (?, ?, ?)
        ON CONFLICT(profile_id, movie_id) DO UPDATE SET explored_at = excluded.explored_at
      `)
      .run(profileId, movieId, now);
  }

  public getRecentlyExplored(profileId: string, limit = 8): number[] {
    const rows = this.db
      .prepare(
        'SELECT movie_id FROM recently_explored WHERE profile_id = ? ORDER BY explored_at DESC LIMIT ?'
      )
      .all(profileId, limit) as Array<{ movie_id: number }>;
    return rows.map((r) => r.movie_id);
  }
}
