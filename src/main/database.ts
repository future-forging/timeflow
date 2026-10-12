import { DatabaseSync } from 'node:sqlite'
import path from 'node:path'
import fs from 'node:fs'
import { app } from 'electron'
import { runMigrations } from './migrations'

let dbInstance: DatabaseSync | null = null

export function initDatabase(customPath?: string): DatabaseSync {
  if (dbInstance) {
    return dbInstance
  }

  let dbPath = customPath
  if (!dbPath) {
    const userData = app.getPath('userData')
    dbPath = path.join(userData, 'timeflow.sqlite')

    // Safeguard data: if current database does not exist, check legacy directories and copy
    if (!fs.existsSync(dbPath)) {
      const appData = app.getPath('appData')
      const legacyPaths = [
        path.join(appData, 'timeflow', 'timeflow.sqlite'),
        path.join(appData, '时序', 'timeflow.sqlite')
      ]
      for (const legacy of legacyPaths) {
        if (fs.existsSync(legacy) && legacy !== dbPath) {
          const targetDir = path.dirname(dbPath)
          if (!fs.existsSync(targetDir)) {
            fs.mkdirSync(targetDir, { recursive: true })
          }
          try {
            fs.copyFileSync(legacy, dbPath)
            console.log(`[Database] Auto-migrated data from ${legacy} to ${dbPath}`)
          } catch (err) {
            console.error(`[Database] Failed to auto-migrate from ${legacy}:`, err)
          }
          break
        }
      }
    }
  }

  const dir = path.dirname(dbPath)
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true })
  }

  const db = new DatabaseSync(dbPath)

  // Configure SQLite PRAGMAs
  db.exec('PRAGMA foreign_keys = ON;')
  db.exec('PRAGMA journal_mode = WAL;')

  // Run schema migrations
  runMigrations(db)

  dbInstance = db
  return db
}

export function getDatabase(): DatabaseSync {
  if (!dbInstance) {
    throw new Error('Database has not been initialized. Call initDatabase() first.')
  }
  return dbInstance
}

export function closeDatabase(): void {
  if (dbInstance) {
    dbInstance.close()
    dbInstance = null
  }
}
