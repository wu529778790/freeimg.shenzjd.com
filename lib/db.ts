import { DatabaseSync } from 'node:sqlite'
import path from 'node:path'

/**
 * SQLite 数据库客户端(服务端专用)
 *
 * 背景:线上 Turso 免费额度被读流量挤爆(2026-12-28),而本站对数据库只有读操作,
 * 因此整体切换为本地 SQLite 文件只读查询——零网络请求、零外部依赖(Node 内置
 * node:sqlite,23.4 起无需 flag),也彻底消除数据库配额问题。
 *
 * 数据文件:data/freeimg.db.gz(压缩后进仓库,Docker 构建时解压为 data/freeimg.db)。
 * 路径可用 SQLITE_PATH 覆盖(容器内默认 /app/data/freeimg.db)。
 * 数据更新方式:本地重新导出 db 后 gzip 覆盖 data/freeimg.db.gz 再发版。
 *
 * 返回结构保持与 @libsql/client 一致({ rows }),调用方(lib/prompts.ts)只改 import。
 */
let db: DatabaseSync | null = null

function openDb(): DatabaseSync {
  const p = process.env.SQLITE_PATH || './data/freeimg.db'
  try {
    return new DatabaseSync(p, { readOnly: true })
  } catch (e) {
    // Next standalone 的 server.js 会 chdir 到自身目录(.next/standalone),
    // 从仓库根直接启动时默认相对路径会落空,回退到上两级的项目 data/
    if (!process.env.SQLITE_PATH) {
      const fallback = path.resolve(process.cwd(), '../../data/freeimg.db')
      try {
        return new DatabaseSync(fallback, { readOnly: true })
      } catch {
        throw e
      }
    }
    throw e
  }
}

function getDb(): DatabaseSync {
  if (!db) {
    db = openDb()
  }
  return db
}

export async function execute(
  sql: string,
  args: (string | number | null)[] = []
): Promise<{ rows: Record<string, unknown>[] }> {
  const stmt = getDb().prepare(sql)
  return { rows: stmt.all(...args) as Record<string, unknown>[] }
}
