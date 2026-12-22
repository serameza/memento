import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { auth } from '@/auth'

export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const id = req.nextUrl.searchParams.get('id')
  if (!id) {
    return NextResponse.json({ error: 'Missing id' }, { status: 400 })
  }
  const canvas = await prisma.canvas.findFirst({
    where: { id, userId: session.user.id },
    select: { id: true, name: true, data: true, updatedAt: true },
  })
  if (!canvas) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }
  return NextResponse.json({ canvas })
}

export async function POST(req: Request) {
  try {
    const session = await auth()
    if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const body = await req.json()
    const { id, name, data } = body

    if (id) {
      const canvas = await prisma.canvas.update({
        where: { id, userId: session.user.id },
        data: { name, data },
      })
      return NextResponse.json({ success: true, canvas })
    } else {
      const canvas = await prisma.canvas.create({
        data: {
          name,
          data,
          userId: session.user.id,
        },
      })
      return NextResponse.json({ success: true, canvas })
    }
  } catch (error) {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
