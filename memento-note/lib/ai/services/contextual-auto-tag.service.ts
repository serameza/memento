/**
 * Contextual Auto-Tagging Service
 * Suggests labels from the current notebook's existing labels
 * OR creates new label suggestions for empty notebooks
 */

import { prisma } from '@/lib/prisma'
import { getTagsProvider } from '@/lib/ai/factory'
import { getSystemConfig } from '@/lib/config'
import { LanguageDetectionService } from './language-detection.service'
import { generateText } from 'ai'

interface LabelSuggestion {
  label: string
  confidence: number // 0-100
  reasoning?: string
  isNewLabel?: boolean // true if this is a suggestion to CREATE a new label
}

class ContextualAutoTagService {
  private languageDetection: LanguageDetectionService

  constructor() {
    this.languageDetection = new LanguageDetectionService()
  }

  /**
   * Suggest labels for a note
   * @param noteContent - Content of the note
   * @param notebookId - ID of the notebook (to get available labels)
   * @param userId - User ID
   * @returns Array of label suggestions (max 3)
   */
  async suggestLabels(
    noteContent: string,
    notebookId: string | null,
    userId: string,
    _uiLanguage: string = 'en',
  ): Promise<LabelSuggestion[]> {
    // If no notebook, return empty (no context)
    if (!notebookId) {
      return []
    }

    // Detect the language of the note content
    const { language: contentLanguage } = await this.languageDetection.detectLanguage(noteContent)

    // Get notebook with its labels
    const notebook = await prisma.notebook.findFirst({
      where: {
        id: notebookId,
        userId,
      },
      include: {
        labels: {
          orderBy: {
            name: 'asc',
          },
        },
      },
    })

    if (!notebook) {
      return []
    }

    // CASE 1: Notebook has existing labels → suggest from them
    if (notebook.labels.length > 0) {
      const existing = await this.suggestFromExistingLabels(noteContent, notebook, contentLanguage)
      if (existing.length > 0) return existing
      // Fallback: no existing label matched → suggest new ones too
    }

    // CASE 2: No labels in notebook (or none matched) → suggest NEW labels
    return await this.suggestNewLabels(noteContent, notebook, contentLanguage)
  }

  /**
   * Suggest labels from existing labels in the notebook
   */
  private async suggestFromExistingLabels(
    noteContent: string,
    notebook: any,
    contentLanguage: string,
  ): Promise<LabelSuggestion[]> {
    const availableLabels = notebook.labels.map((l: any) => l.name)
    const labelList = availableLabels.map((l: string) => `- ${l}`).join('\n')

    try {
      const config = await getSystemConfig()
      const provider = getTagsProvider(config)
      const model = provider.getModel()

      const systemPrompt = `You suggest labels for notes from an existing list.
Rules:
- Only suggest a label if DIRECTLY related to THIS note's content
- Do NOT suggest labels just because they exist
- Maximum 2 suggestions
- Confidence < 0.7 = do not suggest
- If NO label is relevant, return: {"suggestions":[]}
Output JSON only: {"suggestions":[{"label":"name","confidence":0.85,"reasoning":"why"}]}`

      const userPrompt = `Note (language: ${contentLanguage}):
${noteContent.substring(0, 2000)}

Available labels:
${labelList}

Suggest relevant labels from the list above.`

      const { text } = await generateText({
        model,
        system: systemPrompt,
        prompt: userPrompt,
        temperature: 0.3,
      })

      const parsed = this.parseAIResponse(text)
      if (!parsed) return []

      const lowerAvailable = availableLabels.map((l: string) => l.toLowerCase())
      const suggestions = parsed
        .filter(
          (s: any) =>
            s.label && lowerAvailable.includes(s.label.toLowerCase()) && (s.confidence || 0) > 0.5,
        )
        .map((s: any) => {
          const originalLabel =
            availableLabels.find((l: string) => l.toLowerCase() === s.label.toLowerCase()) ||
            s.label
          return {
            label: originalLabel,
            confidence: Math.round(s.confidence * 100),
            reasoning: s.reasoning || '',
            isNewLabel: false,
          }
        })
        .sort((a: any, b: any) => b.confidence - a.confidence)
        .slice(0, 3)

      return suggestions as LabelSuggestion[]
    } catch (error) {
      console.error('Failed to suggest labels:', error)
      return []
    }
  }

  /**
   * Suggest NEW labels to create for empty notebooks
   */
  private async suggestNewLabels(
    noteContent: string,
    notebook: any,
    contentLanguage: string,
  ): Promise<LabelSuggestion[]> {
    try {
      const config = await getSystemConfig()
      const provider = getTagsProvider(config)
      const model = provider.getModel()

      const systemPrompt = `You suggest labels to organize notes.
Rules:
- Suggest 1-3 short labels (max 1-2 words)
- Labels MUST be in the SAME LANGUAGE as the note content
- Labels must be lowercase
- Maximum 3 suggestions, confidence < 0.6 = do not suggest
Output JSON only: {"suggestions":[{"label":"name","confidence":0.85,"reasoning":"why"}]}`

      const userPrompt = `Note (language: ${contentLanguage}):
${noteContent.substring(0, 2000)}

Notebook: ${notebook.name}

Note language detected: ${contentLanguage}
Respond with labels in ${contentLanguage} (same language as the note).`

      const { text } = await generateText({
        model,
        system: systemPrompt,
        prompt: userPrompt,
        temperature: 0.3,
      })

      const parsed = this.parseAIResponse(text)
      if (!parsed) return []

      const suggestions = parsed
        .filter((s: any) => s.label && s.label.length > 0 && (s.confidence || 0) > 0.3)
        .map((s: any) => ({
          label: s.label,
          confidence: Math.round(s.confidence * 100),
          reasoning: s.reasoning || '',
          isNewLabel: true,
        }))
        .sort((a: any, b: any) => b.confidence - a.confidence)
        .slice(0, 5)

      return suggestions as LabelSuggestion[]
    } catch (error) {
      console.error('Failed to suggest new labels:', error)
      return []
    }
  }

  /** Parse AI JSON response with fallback strategies */
  private parseAIResponse(response: string): any[] | null {
    try {
      let parsed: any

      try {
        parsed = JSON.parse(response)
      } catch {
        const codeBlockMatch = response.match(/```(?:json)?\s*(\{[\s\S]*?\}|\[[\s\S]*?\])\s*```/)
        if (codeBlockMatch) {
          parsed = JSON.parse(codeBlockMatch[1])
        } else {
          const jsonMatch = response.match(/\{[\s\S]*\}/) || response.match(/\[[\s\S]*\]/)
          if (!jsonMatch) return null
          let cleaned = jsonMatch[0]
          cleaned = cleaned.replace(/,\s*([}\]])/g, '$1')
          cleaned = cleaned.replace(/([{,]\s*)([a-zA-Z_][a-zA-Z0-9_]*)\s*:/g, '$1"$2":')
          parsed = JSON.parse(cleaned)
        }
      }

      if (parsed.suggestions && Array.isArray(parsed.suggestions)) return parsed.suggestions
      if (Array.isArray(parsed)) return parsed
      return null
    } catch {
      return null
    }
  }
}

// Export singleton instance
export const contextualAutoTagService = new ContextualAutoTagService()
