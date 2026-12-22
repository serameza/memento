'use server'

import { revalidatePath } from 'next/cache'
import { auth } from '@/auth'
import prisma from '@/lib/prisma'
import { AI_MODEL_PRICES_KEY, parseModelPrices, type ModelPrice } from '@/lib/ai/usage/prices'

async function checkAdmin() {
  const session = await auth()
  if (!session?.user?.id || (session.user as { role?: string }).role !== 'ADMIN') {
    throw new Error('Unauthorized: Admin access required')
  }
}

/** Saves the price of one model (dollars per million tokens, or per audio minute). Empty = no price. */
export async function saveAiModelPrice(key: string, price: ModelPrice): Promise<void> {
  await checkAdmin()
  if (!key || key.length > 200) throw new Error('Invalid model')

  const row = await prisma.systemConfig.findUnique({ where: { key: AI_MODEL_PRICES_KEY } })
  const prices = parseModelPrices(row?.value)
  // Through the parser: keeps only finite, non-negative numbers.
  const clean = parseModelPrices(JSON.stringify({ [key]: price }))[key]
  if (clean) prices[key] = clean
  else delete prices[key]

  const value = JSON.stringify(prices)
  await prisma.systemConfig.upsert({
    where: { key: AI_MODEL_PRICES_KEY },
    create: { key: AI_MODEL_PRICES_KEY, value },
    update: { value },
  })
  revalidatePath('/admin/ai-spend')
}
