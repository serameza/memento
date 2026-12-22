import { getChatProvider } from '../factory'
import { getSystemConfig } from '@/lib/config'
import { languageName } from '@/lib/ai/language-names'

interface StudyDay {
  date: string
  noteIds: string[]
  noteTitles: string[]
  activity: string
}

interface StudyPlan {
  days: StudyDay[]
  totalDays: number
  notesPerDay: number
}

/** Activities of the plan built without AI, when the model's answer cannot be read. */
const FALLBACK_LABELS: Record<string, { first: string; review: string }> = {
  en: { first: 'First reading', review: 'Review {count} notes' },
  fr: { first: 'Première lecture', review: 'Revoir {count} notes' },
  es: { first: 'Primera lectura', review: 'Repasar {count} notas' },
  de: { first: 'Erste Lektüre', review: '{count} Notizen wiederholen' },
  it: { first: 'Prima lettura', review: 'Ripassa {count} note' },
  pt: { first: 'Primeira leitura', review: 'Rever {count} notas' },
  nl: { first: 'Eerste lezing', review: '{count} notities herhalen' },
  pl: { first: 'Pierwsze czytanie', review: 'Powtórka notatek: {count}' },
  ru: { first: 'Первое чтение', review: 'Повторение заметок: {count}' },
  zh: { first: '第一次阅读', review: '复习 {count} 条笔记' },
  ja: { first: '最初の読み', review: '{count}件のノートを復習' },
  ko: { first: '첫 번째 읽기', review: '{count}개 노트 복습' },
  ar: { first: 'القراءة الأولى', review: 'مراجعة الملاحظات: {count}' },
  fa: { first: 'اولین مطالعه', review: 'مرور {count} یادداشت' },
  hi: { first: 'पहली पढ़ाई', review: '{count} नोट दोहराएँ' },
}

class StudyPlannerService {
  async generate(
    notes: Array<{ id: string; title: string }>,
    examDate: string,
    language?: string,
  ): Promise<StudyPlan> {
    const langName = languageName(language) ?? 'English'

    const exam = new Date(examDate)
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const daysUntilExam = Math.max(
      1,
      Math.ceil((exam.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)),
    )

    const notesList = notes.map((n, i) => `${i + 1}. ${n.title} (id: ${n.id})`).join('\n')

    const prompt = `Tu es un expert en pédagogie et apprentissage. Crée un planning de révision optimisé.

DATE DE L'EXAMEN : ${examDate}
JOURS RESTANTS : ${daysUntilExam}
LANGUE : ${langName}

NOTES À RÉVISER :
${notesList}

Crée un planning qui répartit ces notes sur ${daysUntilExam} jours en utilisant la répétition espacée :
- Les premiers jours : couvrir tout le programme une fois
- Les jours suivants : revoir les notes difficiles plus fréquemment
- Les derniers jours : révision globale et fiches synthèses
- Inclus des jours de repos légers (relecture rapide)

FORMAT JSON UNIQUEMENT :
\`\`\`json
{
  "days": [
    {
      "date": "YYYY-MM-DD",
      "noteIds": ["id1", "id2"],
      "activity": "Description courte de l'activité du jour"
    }
  ]
}
\`\`\`

Génère exactement ${Math.min(daysUntilExam, 30)} entrées de jours (max 30).
Les dates vont de aujourd'hui (${today.toISOString().slice(0, 10)}) jusqu'à la veille de l'examen.
Chaque jour doit avoir 1-4 notes à réviser avec une activité descriptive.`

    const config = await getSystemConfig()
    const provider = getChatProvider(config)
    const raw = await provider.generateText(prompt)

    return this.parseResponse(raw, notes, daysUntilExam, language)
  }

  private parseResponse(
    raw: string,
    notes: Array<{ id: string; title: string }>,
    totalDays: number,
    language?: string,
  ): StudyPlan {
    const jsonMatch = raw.match(/```json\s*([\s\S]+?)\s*```/)
    let jsonStr = jsonMatch ? jsonMatch[1] : raw

    const start = jsonStr.indexOf('{')
    const end = jsonStr.lastIndexOf('}')
    if (start >= 0 && end > start) {
      jsonStr = jsonStr.slice(start, end + 1)
    }

    try {
      const parsed = JSON.parse(jsonStr)
      const titleMap = new Map(notes.map((n) => [n.id, n.title]))

      const days: StudyDay[] = (parsed.days || []).map((d: any) => ({
        date: String(d.date || ''),
        noteIds: Array.isArray(d.noteIds) ? d.noteIds.map(String) : [],
        noteTitles: (Array.isArray(d.noteIds) ? d.noteIds : []).map(
          (id: string) => titleMap.get(id) || 'Note',
        ),
        activity: String(d.activity || ''),
      }))

      return {
        days,
        totalDays: days.length,
        notesPerDay: days.length > 0 ? Math.round(notes.length / days.length) : 0,
      }
    } catch {
      // Fallback: simple distribution
      const labels = FALLBACK_LABELS[language ?? 'en'] ?? FALLBACK_LABELS.en!
      const days: StudyDay[] = []
      const today = new Date()
      const notesPerDay = Math.max(1, Math.ceil(notes.length / Math.min(totalDays, 14)))
      for (let i = 0; i < Math.min(totalDays, 14); i++) {
        const date = new Date(today)
        date.setDate(date.getDate() + i)
        const dayNotes = notes.slice(i * notesPerDay, (i + 1) * notesPerDay)
        if (dayNotes.length === 0 && i > 0) break
        days.push({
          date: date.toISOString().slice(0, 10),
          noteIds: dayNotes.map((n) => n.id),
          noteTitles: dayNotes.map((n) => n.title),
          activity:
            i === 0 ? labels.first : labels.review.replace('{count}', String(dayNotes.length)),
        })
      }

      return { days, totalDays: days.length, notesPerDay }
    }
  }
}

export const studyPlannerService = new StudyPlannerService()
