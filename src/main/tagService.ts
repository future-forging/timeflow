import crypto from 'node:crypto'
import { getDatabase } from './database'
import type { Tag } from '../shared/types'

export function listTags(): Tag[] {
  const db = getDatabase()
  const stmt = db.prepare('SELECT id, name, color, created_at_utc FROM tags ORDER BY name ASC')
  return stmt.all() as unknown as Tag[]
}

export function createTag(name: string, color: string): Tag {
  const trimmedName = name.trim()
  if (!trimmedName) {
    throw new Error('Tag name cannot be empty')
  }

  const db = getDatabase()
  const existingStmt = db.prepare('SELECT id, name, color, created_at_utc FROM tags WHERE name = ?')
  const existing = existingStmt.get(trimmedName) as unknown as Tag | undefined
  if (existing) {
    return existing
  }

  const id = crypto.randomUUID()
  const nowUtc = new Date().toISOString()
  const validColor = color || '#1677ff'

  const insertStmt = db.prepare('INSERT INTO tags (id, name, color, created_at_utc) VALUES (?, ?, ?, ?)')
  insertStmt.run(id, trimmedName, validColor, nowUtc)

  return {
    id,
    name: trimmedName,
    color: validColor,
    created_at_utc: nowUtc
  }
}

export function updateTag(id: string, name: string, color: string): Tag {
  const trimmedName = name.trim()
  if (!trimmedName) {
    throw new Error('标签名称不能为空')
  }

  const db = getDatabase()
  const duplicate = db.prepare('SELECT id FROM tags WHERE name = ? AND id != ?').get(trimmedName, id)
  if (duplicate) {
    throw new Error('已存在同名标签')
  }

  const validColor = color || '#1677ff'
  const updateStmt = db.prepare('UPDATE tags SET name = ?, color = ? WHERE id = ?')
  updateStmt.run(trimmedName, validColor, id)

  const updated = db.prepare('SELECT id, name, color, created_at_utc FROM tags WHERE id = ?').get(id) as unknown as Tag | undefined
  if (!updated) {
    throw new Error('未找到指定标签')
  }
  return updated
}

export function deleteTag(id: string): boolean {
  const db = getDatabase()
  const stmt = db.prepare('DELETE FROM tags WHERE id = ?')
  stmt.run(id)
  return true
}
