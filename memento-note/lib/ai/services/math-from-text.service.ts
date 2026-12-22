import { generateText } from 'ai'
import { getChatProvider } from '../factory'
import { getSystemConfig } from '@/lib/config'
import { isValidLatex } from '@/lib/slides/spec'
import { cleanAITextResponse } from '@/lib/ai/utils/clean-ai-response'

class MathFromTextService {
  async generate(description: string): Promise<string> {
    if (!description?.trim()) {
      throw new Error('Description is required')
    }

    const systemPrompt = `You are a mathematician and LaTeX expert.
Convert the user's natural language description into a single valid LaTeX equation.

CRITICAL RULES:
- Output ONLY the raw LaTeX code — no preamble, no explanation, no markdown fence, no \\[ or \\( delimiters.
- Use standard amsmath/amssymb syntax.
- Never output \\documentclass, \\begin{document}, or $$ delimiters.

Examples:
- "the quadratic formula" -> x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}
- "Pythagorean theorem" -> a^2 + b^2 = c^2
- "Euler's identity" -> e^{i\\pi} + 1 = 0
- "la dérivée de x au carré" -> \\frac{d}{dx} x^2 = 2x`

    const config = await getSystemConfig()
    const model = getChatProvider(config).getModel()
    let prompt = `Convert this to LaTeX:\n\n${description}`
    // KaTeX renders the result in the note: an expression it cannot parse is sent back once.
    for (let attempt = 0; attempt < 2; attempt++) {
      const { text } = await generateText({ model, system: systemPrompt, prompt, temperature: 0 })
      const latex = this.extractLatex(cleanAITextResponse(text))
      if (isValidLatex(latex)) return latex
      prompt = `Convert this to LaTeX:\n\n${description}\n\nYour previous answer did not compile with KaTeX:\n${latex}\nReply with corrected LaTeX only.`
    }
    throw new Error('Could not produce valid LaTeX')
  }

  private extractLatex(response: string): string {
    const codeBlock = response.match(/```(?:latex|tex|math)?\n([\s\S]+?)\n```/)
    if (codeBlock) return codeBlock[1].trim()
    return response
      .replace(/^\\\[|\\\]$/g, '')
      .replace(/^\\\(|\\\)$/g, '')
      .replace(/^\$\$|\$\$$/g, '')
      .trim()
  }
}

export const mathFromTextService = new MathFromTextService()
