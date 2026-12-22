import { createServer } from 'http'
import { createHmac, timingSafeEqual } from 'crypto'
import { Server } from 'socket.io'

const SOCKET_PORT = parseInt(process.env.SOCKET_PORT || '3002')
const HTTP_PORT = parseInt(process.env.SOCKET_HTTP_PORT || '3003')
const INTERNAL_KEY = process.env.SOCKET_INTERNAL_KEY || ''
// Only the app may open sockets (comma-separated list; defaults to the app URL).
const ALLOWED_ORIGINS = (process.env.SOCKET_CORS_ORIGIN || process.env.NEXTAUTH_URL || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean)

if (!INTERNAL_KEY) {
  console.error(
    '[socket] SOCKET_INTERNAL_KEY is not set: every connection and /emit call will be refused.',
  )
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a)
  const bb = Buffer.from(b)
  return ab.length === bb.length && timingSafeEqual(ab, bb)
}

/** Verifies a token from lib/socket-token.ts (same format, same key). */
function verifySocketToken(
  token: unknown,
): { userId: string; sessionId: string; name: string } | null {
  if (!INTERNAL_KEY || typeof token !== 'string') return null
  const [payload, signature] = token.split('.')
  if (!payload || !signature) return null
  const expected = createHmac('sha256', INTERNAL_KEY).update(payload).digest('base64url')
  if (!safeEqual(signature, expected)) return null
  try {
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    if (typeof claims.exp !== 'number' || claims.exp < Math.floor(Date.now() / 1000)) return null
    if (typeof claims.userId !== 'string' || typeof claims.sessionId !== 'string') return null
    return {
      userId: claims.userId,
      sessionId: claims.sessionId,
      name: String(claims.name || 'Guest'),
    }
  } catch {
    return null
  }
}

// ─── Socket.io Server ────────────────────────────────────────────────────────

const io = new Server(SOCKET_PORT, {
  cors: {
    origin: ALLOWED_ORIGINS,
    methods: ['GET', 'POST'],
    credentials: true,
  },
})

const rooms = new Map<
  string,
  Map<
    string,
    { userId: string; name: string; cursor: { x: number; y: number } | null; color: string }
  >
>()

const COLORS = [
  '#e57373',
  '#81c784',
  '#64b5f6',
  '#ffb74d',
  '#ba68c8',
  '#4dd0e1',
  '#f06292',
  '#aed581',
  '#ff8a65',
  '#4fc3f7',
  '#dce775',
  '#f48fb1',
]

// ─── In-memory node locking ─────────────────────────────────────────────────
// Locks are short-lived by design, so a Map with a TTL is enough for a single instance.
// Several instances would need a shared store (Redis SET NX EX).

const LOCK_TTL_MS = 15_000

interface IdeaLock {
  userId: string
  userName: string
  lockedAt: number
  timeoutHandle: ReturnType<typeof setTimeout>
}

// Map<sessionId, Map<ideaId, IdeaLock>>
const ideaLocks = new Map<string, Map<string, IdeaLock>>()

function acquireLock(sessionId: string, ideaId: string, userId: string, userName: string): boolean {
  if (!ideaLocks.has(sessionId)) {
    ideaLocks.set(sessionId, new Map())
  }
  const sessionLocks = ideaLocks.get(sessionId)!
  const existing = sessionLocks.get(ideaId)

  if (existing && existing.userId !== userId) {
    const age = Date.now() - existing.lockedAt
    if (age < LOCK_TTL_MS) return false
    // expired lock: drop it
    clearTimeout(existing.timeoutHandle)
    sessionLocks.delete(ideaId)
  }

  const handle = setTimeout(() => {
    releaseLock(sessionId, ideaId, userId, true)
    io.to(sessionId).emit('idea:unlocked', { ideaId, reason: 'ttl_expired' })
  }, LOCK_TTL_MS)

  sessionLocks.set(ideaId, { userId, userName, lockedAt: Date.now(), timeoutHandle: handle })
  return true
}

function releaseLock(sessionId: string, ideaId: string, userId: string, expired = false): boolean {
  const sessionLocks = ideaLocks.get(sessionId)
  if (!sessionLocks) return false
  const lock = sessionLocks.get(ideaId)
  if (!lock || lock.userId !== userId) return false
  if (!expired) clearTimeout(lock.timeoutHandle)
  sessionLocks.delete(ideaId)
  return true
}

function releaseAllLocksForUser(sessionId: string, userId: string): string[] {
  const sessionLocks = ideaLocks.get(sessionId)
  if (!sessionLocks) return []
  const released: string[] = []
  for (const [ideaId, lock] of sessionLocks.entries()) {
    if (lock.userId === userId) {
      clearTimeout(lock.timeoutHandle)
      sessionLocks.delete(ideaId)
      released.push(ideaId)
    }
  }
  return released
}

// ─── Socket.io Middleware ─────────────────────────────────────────────────────

// Identity and session come only from a token signed by the app after a membership check;
// whatever the client claims in handshake.auth is ignored.
io.use((socket, next) => {
  const claims = verifySocketToken(socket.handshake.auth.token)
  if (!claims) {
    return next(new Error('Unauthorized'))
  }

  socket.data.userId = claims.userId
  socket.data.sessionId = claims.sessionId
  socket.data.name = claims.name
  socket.data.isGuest = false
  next()
})

// ─── Socket.io Connection Handler ────────────────────────────────────────────

io.on('connection', (socket) => {
  const sessionId = socket.data.sessionId
  const userId = socket.data.userId
  const name = socket.data.name

  socket.join(sessionId)

  if (!rooms.has(sessionId)) {
    rooms.set(sessionId, new Map())
  }

  const colorIdx = rooms.get(sessionId)!.size % COLORS.length
  const color = COLORS[colorIdx]

  // Keyed by socket.id, not userId, so that page reloads and several tabs work
  rooms.get(sessionId)!.set(socket.id, { name, cursor: null, color, userId })

  io.to(sessionId).emit(
    'presence:update',
    Array.from(rooms.get(sessionId)!.values()).map((data) => ({
      userId: data.userId,
      name: data.name,
      cursor: data.cursor,
      color: data.color,
    })),
  )

  // ── Cursor ───────────────────────────────────────────────────────────────

  socket.on('cursor:move', (cursor: { x: number; y: number }) => {
    const room = rooms.get(sessionId)
    if (!room) return
    const user = room.get(socket.id)
    if (!user) return
    user.cursor = cursor
    socket.to(sessionId).emit('cursor:update', { userId, cursor })
  })

  // ── Ideas ────────────────────────────────────────────────────────────────

  socket.on(
    'idea:added',
    (data: { ideaId: string; title: string; userId: string; userName: string }) => {
      socket.to(sessionId).emit('idea:added', data)
    },
  )

  socket.on('idea:dismissed', (data: { ideaId: string; userId: string }) => {
    // release the lock this user may hold on the idea
    releaseLock(sessionId, data.ideaId, userId)
    socket.to(sessionId).emit('idea:dismissed', data)
  })

  socket.on(
    'idea:moved',
    (data: { ideaId: string; positionX: number; positionY: number; userId: string }) => {
      socket.to(sessionId).emit('idea:moved', data)
    },
  )

  socket.on(
    'activity:new',
    (data: { action: string; userId: string; userName: string; details: any }) => {
      io.to(sessionId).emit('activity:new', data)
    },
  )

  // ── Node locking ─────────────────────────────────────────────────────────

  socket.on('idea:lock_request', (data: { ideaId: string }) => {
    const acquired = acquireLock(sessionId, data.ideaId, userId, name)
    if (acquired) {
      // the whole room is told: the node is greyed out for everyone else
      io.to(sessionId).emit('idea:locked', {
        ideaId: data.ideaId,
        lockedBy: userId,
        lockedByName: name,
        ttl: LOCK_TTL_MS,
      })
    } else {
      // only the requester hears about the refusal
      const lock = ideaLocks.get(sessionId)?.get(data.ideaId)
      socket.emit('idea:lock_denied', {
        ideaId: data.ideaId,
        lockedBy: lock?.userId,
        lockedByName: lock?.userName,
      })
    }
  })

  socket.on('idea:unlock', (data: { ideaId: string }) => {
    const released = releaseLock(sessionId, data.ideaId, userId)
    if (released) {
      io.to(sessionId).emit('idea:unlocked', { ideaId: data.ideaId })
    }
  })

  // ── Disconnect ───────────────────────────────────────────────────────────

  socket.on('disconnect', () => {
    // release every lock held by this user
    const releasedIds = releaseAllLocksForUser(sessionId, userId)
    for (const ideaId of releasedIds) {
      io.to(sessionId).emit('idea:unlocked', { ideaId })
    }

    const room = rooms.get(sessionId)
    if (room) {
      room.delete(socket.id)
      if (room.size === 0) {
        rooms.delete(sessionId)
        ideaLocks.delete(sessionId)
      } else {
        io.to(sessionId).emit(
          'presence:update',
          Array.from(room.values()).map((d) => ({
            userId: d.userId,
            name: d.name,
            cursor: d.cursor,
            color: d.color,
          })),
        )
      }
    }
  })
})

// ─── Internal HTTP endpoint ─────────────────────────────────────────────────
// Lets the API routes emit socket events. Protected by SOCKET_INTERNAL_KEY.

const httpServer = createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/emit') {
    const key = req.headers['x-internal-key']
    if (!INTERNAL_KEY || typeof key !== 'string' || !safeEqual(key, INTERNAL_KEY)) {
      res.writeHead(403).end('Forbidden')
      return
    }
    let body = ''
    req.on('data', (chunk) => (body += chunk))
    req.on('end', () => {
      try {
        const { sessionId, event, data } = JSON.parse(body)
        if (!sessionId || !event) {
          res.writeHead(400).end('Missing sessionId or event')
          return
        }
        io.to(sessionId).emit(event, data)
        res.writeHead(200).end('ok')
      } catch {
        res.writeHead(400).end('Invalid JSON')
      }
    })
  } else {
    res.writeHead(404).end()
  }
})

httpServer.listen(HTTP_PORT, () => {
  console.log(`Socket.io internal HTTP endpoint listening on port ${HTTP_PORT}`)
})

console.log(`Socket.io server running on port ${SOCKET_PORT}`)
