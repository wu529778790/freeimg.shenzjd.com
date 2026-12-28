# 构建阶段：编译 Next.js(SSR + API)
# node:24:运行时用 Node 内置 node:sqlite 读本地 SQLite(23.4 起无需 --experimental-sqlite flag,
# node:22 线仍需 flag),升版本后与本地开发环境(v24)对齐
FROM node:24-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# 运行阶段：Next standalone 单进程服务(自带静态资源 + gzip)
FROM node:24-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
# Node 内存参数(小内存服务器关键)。
#
# V8 的默认堆上限是「按物理内存推导」的,而容器里读到的是**宿主机**内存 ——
# 十几个容器共用一台机器时,每个 Node 都以为整机内存都是自己的,于是 GC 非常消极:
# 临时对象(SSR 渲染树、查询结果、图片 base64)堆着不回收,RSS 一路涨到几百 MB。
# 这就是「逻辑很简单却占这么多」的真实原因,不是代码里有泄漏。
#
# --max-old-space-size=256  老生代上限。实测空闲 RSS 147MB、单页 SSR 峰值远低于此,
#                           压到 256 会让 V8 提前 GC,把内存还给系统。
# --max-semi-space-size=4   新生代每个半区上限(默认 16MB,三区合计 ~48MB)。
#                           降到 4MB 省下约 30MB 常驻,代价只是 GC 稍频繁。
ENV NODE_OPTIONS="--max-old-space-size=256 --max-semi-space-size=4"

# 拷贝 standalone 产物、静态资源与 public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

# SQLite 数据库(压缩后随仓库进构建上下文,解压到默认路径 ./data/freeimg.db;
# 可用 SQLITE_PATH 覆盖)。数据为只读备份,更新数据 = 替换 gz 后重新构建发版
COPY data/freeimg.db.gz /tmp/freeimg.db.gz
RUN mkdir -p ./data && gunzip -c /tmp/freeimg.db.gz > ./data/freeimg.db && rm /tmp/freeimg.db.gz

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -qO- http://localhost:3000/ >/dev/null 2>&1 || exit 1

# 运行时无需数据库凭据(SQLite 本地文件只读);历史 TURSO_* 环境变量已不再使用,可从 .env 移除
CMD ["node", "server.js"]
