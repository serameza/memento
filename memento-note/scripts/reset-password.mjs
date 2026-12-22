// Gives an account a new password, for servers that cannot send e-mail:
//   docker compose exec app node scripts/reset-password.mjs person@example.com
// The new password is random and shown once. The person changes it in Settings → Profile.
import { randomBytes } from 'node:crypto'
import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const email = process.argv[2]?.trim().toLowerCase()
if (!email) {
  console.error('Usage: node scripts/reset-password.mjs person@example.com')
  process.exit(1)
}

const prisma = new PrismaClient()
try {
  const user = await prisma.user.findFirst({
    where: { email: { equals: email, mode: 'insensitive' } },
    select: { id: true, email: true },
  })
  if (!user) {
    console.error(`No account uses ${email}.`)
    process.exitCode = 1
  } else {
    const password = randomBytes(12).toString('base64url')
    await prisma.user.update({
      where: { id: user.id },
      // The version change signs out every open session of the account.
      data: { password: await bcrypt.hash(password, 10), sessionVersion: { increment: 1 } },
    })
    console.log(`New password for ${user.email}: ${password}`)
  }
} finally {
  await prisma.$disconnect()
}
