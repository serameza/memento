'use server'

import prisma from '@/lib/prisma'

export async function getPublishedNote(slug: string) {
  const note = await prisma.note.findFirst({
    where: { publicSlug: slug, isPublic: true, trashedAt: null },
    select: {
      id: true,
      title: true,
      content: true,
      publishedContent: true,
      publishedTemplate: true,
      publishedSourceHash: true,
      publishedMeta: true,
      publishedAt: true,
      language: true,
      createdAt: true,
      updatedAt: true,
      user: { select: { name: true, image: true } },
    },
  })
  return note
}
