'use client'

import { Fragment, useState, useEffect, useMemo, useRef, useCallback } from 'react'
import { motion } from 'motion/react'
import {
  CalendarDays,
  Search,
  ChevronLeft,
  ChevronRight,
  X,
  Sparkles,
  Loader2,
  FilePlus,
  Home,
  BookOpen,
  Network,
  GraduationCap,
  ListTodo,
  NotebookPen,
  Bot,
  Settings,
  Upload,
  SlidersHorizontal,
  type LucideIcon,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import { consumeRememberedSearchQuery, rememberSearchQuery } from '@/lib/search/restore-search'
import { useNotebooks } from '@/context/notebooks-context'
import { useLanguage } from '@/lib/i18n'
import { usePlural } from '@/lib/i18n/use-plural'
import { useAiConsent } from '@/components/legal/ai-consent-provider'
import type { Note } from '@/lib/types'
import { createNote } from '@/app/actions/notes'
import { useOpenJournalDay } from '@/hooks/use-open-journal-day'
import { semanticSearch } from '@/app/actions/semantic-search'
import { toast } from 'sonner'
import { isAssistantAvailable, openAssistant } from '@/lib/ai/assistant-availability'
import { getNotebookHue, INBOX_HUE, type NotebookHue } from '@/lib/theme/notebook-colors'
import { cn } from '@/lib/utils'
import { useRecentNotes } from '@/lib/navigation/recent-notes'
import { noteInNotebookPath } from '@/lib/navigation/open-note'
import { SearchRecentPreview } from '@/components/search-recent-preview'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { htmlToBlockText } from '@/lib/text/plain-text'

interface SearchMatch {
  id: string
  noteId: string
  noteTitle: string
  path: string
  /** Hue of the note's notebook (inbox: neutral), for the dot. */
  hue: NotebookHue
  type: 'document' | 'heading' | 'paragraph' | 'list'
  headingLevel?: number
  text: string
  matchedText: string
  lineIndex: number
  /** Found by its meaning: it does not contain the words of the query. */
  byMeaning: boolean
}

type FoundNote = Pick<Note, 'id' | 'title' | 'content' | 'notebookId'>

/** A recently opened note, as the palette shows it on an empty query. */
interface RecentRow {
  id: string
  notebookId: string | null
  title: string
  /** Full notebook path (or the inbox), for the preview. */
  path: string
  notebookName: string
  hue: NotebookHue
}

const MAX_RECENT_ROWS = 6
const MAX_MEANING_ROWS = 8

interface SearchModalProps {
  isOpen: boolean
  onClose: () => void
}

/** A palette action: navigation or creation, run with Enter like a search result. */
interface PaletteCommand {
  id: string
  label: string
  description: string
  keywords: string
  icon: LucideIcon
  /** `create`: makes a new note (button reads "Create note"); otherwise opens a place ("Open"). */
  kind?: 'create'
  run: () => void | Promise<void>
}

function foldText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

/** Safe RegExp escape */
function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// Accent-tolerant matching, in step with the server search ("cafe" finds "café").
const ACCENT_VARIANTS: Record<string, string> = {
  a: 'aàáâãäåāăą',
  c: 'cçćč',
  e: 'eèéêëēĕėęě',
  i: 'iìíîïīĭįı',
  n: 'nñńň',
  o: 'oòóôõöøōŏő',
  u: 'uùúûüūŭůűų',
  y: 'yýÿ',
  s: 'sśšş',
  z: 'zźżž',
}

function accentTolerant(word: string): string {
  return [...word]
    .map((ch) => {
      const base = ch
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
      return ACCENT_VARIANTS[base]
        ? `[${ACCENT_VARIANTS[base]}${ACCENT_VARIANTS[base].toUpperCase()}]`
        : escapeRegExp(ch)
    })
    .join('')
}

/** Lines of a note, numbered the same way in the list and in the preview. */
function noteLines(html: string): string[] {
  return htmlToBlockText(html)
    .split(/\n|(?<=\.)\s+(?=[A-Z])/)
    .filter((line) => line.trim())
}

function queryWords(query: string): string[] {
  return query.match(/[\p{L}\p{N}]+/gu) ?? []
}

/** Pattern for highlighting: the raw regex in regex mode, otherwise any query word, accents ignored. */
function highlightPattern(query: string, useRegex: boolean): string {
  if (useRegex) return query
  const words = queryWords(query)
  return words.length ? words.map(accentTolerant).join('|') : escapeRegExp(query)
}

async function searchByMeaning(query: string): Promise<FoundNote[]> {
  const { results } = await semanticSearch(query, { limit: 2 * MAX_MEANING_ROWS })
  return results.map((note) => ({ ...note, id: note.noteId }))
}

export function SearchModal({ isOpen, onClose }: SearchModalProps) {
  const router = useRouter()
  const { notebooks } = useNotebooks()
  const { t } = useLanguage()
  const tp = usePlural()
  const { openDay } = useOpenJournalDay()
  const { hasAiConsent, requestAiConsent } = useAiConsent()

  const [query, setQuery] = useState('')
  const [useRegex, setUseRegex] = useState(false)
  const [caseSensitive, setCaseSensitive] = useState(false)
  const [savedQueries, setSavedQueries] = useState<string[]>([])
  const [wordResults, setWordResults] = useState<FoundNote[]>([])
  const [meaningResults, setMeaningResults] = useState<FoundNote[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [overview, setOverview] = useState<string | null>(null)
  const [overviewLoading, setOverviewLoading] = useState(false)
  const [selectedIndex, setSelectedIndex] = useState(0)

  const inputRef = useRef<HTMLInputElement>(null)
  // Same label as the sidebar search bar: ⌘K on Apple devices, Ctrl K elsewhere.
  const [shortcutLabel, setShortcutLabel] = useState('Ctrl K')
  useEffect(() => {
    if (/Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent)) setShortcutLabel('⌘K')
  }, [])
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Load saved queries from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem('memento-search-saved')
      if (stored) setSavedQueries(JSON.parse(stored))
    } catch {
      // blocked storage or corrupt value: start without saved searches
    }
  }, [])

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50)
      const restored = consumeRememberedSearchQuery()
      setQuery(restored)
      if (!restored) {
        setWordResults([])
        setSelectedIndex(0)
      }
    }
  }, [isOpen])

  // Rebuild notebook path helper
  const getNotebookPath = useCallback(
    (notebookId: string | null | undefined): string => {
      if (!notebookId) return ''
      const segments: string[] = []
      let current = notebooks.find((n) => n.id === notebookId)
      while (current) {
        segments.unshift(current.name)
        const parentId = current.parentId
        current = parentId ? notebooks.find((n) => n.id === parentId) : undefined
      }
      return segments.join(' / ')
    },
    [notebooks],
  )

  const openNoteFromSearch = useCallback(
    (noteId: string) => {
      rememberSearchQuery(query)
      const onHome = typeof window !== 'undefined' && window.location.pathname === '/home'
      const params = onHome ? new URLSearchParams(window.location.search) : new URLSearchParams()
      params.set('openNote', noteId)
      params.set('from', 'search')
      router.push(`/home?${params.toString()}`)
      onClose()
    },
    [query, router, onClose],
  )

  const openRecent = useCallback(
    (row: { id: string; notebookId: string | null }) => {
      router.push(noteInNotebookPath(row.id, row.notebookId))
      onClose()
    },
    [router, onClose],
  )

  const createAndOpen = useCallback(
    async (title: string) => {
      try {
        const note = await createNote({ title: title.trim(), content: '<p></p>' })
        openNoteFromSearch(note.id)
      } catch {
        toast.error(t('searchModal.createFailed'))
      }
    },
    [openNoteFromSearch, t],
  )

  const navCommands = useMemo((): PaletteCommand[] => {
    const go = (href: string) => () => {
      router.push(href)
      onClose()
    }
    return [
      {
        id: 'new-note',
        label: t('searchModal.cmd.newNote'),
        description: t('searchModal.cmd.newNoteDesc'),
        keywords: 'new create note nouvelle creer',
        icon: FilePlus,
        kind: 'create',
        run: () => createAndOpen(''),
      },
      {
        id: 'go-today',
        label: t('searchModal.cmd.today'),
        description: t('searchModal.cmd.todayDesc'),
        keywords: 'home today dashboard accueil aujourd briefing',
        icon: Home,
        run: go('/home'),
      },
      {
        id: 'go-notes',
        label: t('searchModal.cmd.notes'),
        description: t('searchModal.cmd.notesDesc'),
        keywords: 'notes notebooks inbox carnets boite reception',
        icon: BookOpen,
        run: go('/home?forceList=1'),
      },
      {
        id: 'go-tasks',
        label: t('tasks.title'),
        description: t('tasks.description'),
        keywords: 'tasks todo to-do taches cases a faire echeance deadline',
        icon: ListTodo,
        run: go('/tasks'),
      },
      {
        id: 'journal-today',
        label: t('journal.today'),
        description: t('journal.todayHint'),
        keywords: 'daily note today journal diary jour quotidien aujourd',
        icon: NotebookPen,
        run: () => {
          void openDay()
          onClose()
        },
      },
      {
        id: 'go-journal',
        label: t('journal.title'),
        description: t('journal.description'),
        keywords: 'journal diary daily calendar calendrier agenda',
        icon: CalendarDays,
        run: go('/journal'),
      },
      {
        id: 'go-connections',
        label: t('searchModal.cmd.connections'),
        description: t('searchModal.cmd.connectionsDesc'),
        keywords: 'connections insights memory echo liens',
        icon: Network,
        run: go('/insights'),
      },
      {
        id: 'go-revision',
        label: t('searchModal.cmd.revision'),
        description: t('searchModal.cmd.revisionDesc'),
        keywords: 'revision flashcards review cartes',
        icon: GraduationCap,
        run: go('/revision'),
      },
      {
        id: 'go-agents',
        label: t('searchModal.cmd.agents'),
        description: t('searchModal.cmd.agentsDesc'),
        keywords: 'agents briefing veille triage',
        icon: Bot,
        run: go('/agents'),
      },
      {
        id: 'import',
        label: t('searchModal.cmd.import'),
        description: t('searchModal.cmd.importDesc'),
        keywords: 'import evernote notion markdown enex importer',
        icon: Upload,
        run: go('/settings/data'),
      },
      ...(isAssistantAvailable()
        ? [
            {
              id: 'ask-ai',
              label: t('ai.openGlobalAssistant'),
              description: t('ai.chatPlaceholder'),
              keywords: 'ai ia assistant chat ask demander question',
              icon: Sparkles,
              run: () => {
                onClose()
                openAssistant()
              },
            },
          ]
        : []),
      {
        id: 'go-settings',
        label: t('searchModal.cmd.settings'),
        description: t('searchModal.cmd.settingsDesc'),
        keywords: 'settings preferences parametres reglages',
        icon: Settings,
        run: go('/settings'),
      },
    ]
  }, [t, router, onClose, createAndOpen, openDay])

  /** Commands shown above the notes: all of them on an empty query, otherwise those whose words match. */
  const topCommands = useMemo((): PaletteCommand[] => {
    const words = queryWords(foldText(query))
    if (words.length === 0) return navCommands
    return navCommands
      .filter((cmd) => {
        const hay = foldText(`${cmd.label} ${cmd.keywords}`).split(/[^\p{L}\p{N}]+/u)
        return words.every((w) => hay.some((h) => h.startsWith(w)))
      })
      .slice(0, 3)
  }, [navCommands, query])

  const createCommand = useMemo((): PaletteCommand | null => {
    const title = query.trim()
    if (!title || useRegex) return null
    return {
      id: 'create-named',
      label: t('searchModal.cmd.createNamed', { title: title.slice(0, 60) }),
      description: t('searchModal.cmd.createNamedDesc'),
      keywords: '',
      icon: FilePlus,
      kind: 'create',
      run: () => createAndOpen(title),
    }
  }, [query, useRegex, t, createAndOpen])

  // Fetch notes from API with debounce
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)

    if (!query.trim()) {
      setWordResults([])
      setIsLoading(false)
      return
    }

    setIsLoading(true)
    debounceRef.current = setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          search: query.trim(),
          limit: '40',
        })
        const res = await fetch(`/api/notes?${params}`)
        if (!res.ok) throw new Error('search failed')
        const data = await res.json()
        setWordResults(data.data ?? [])
      } catch {
        setWordResults([])
      } finally {
        setIsLoading(false)
      }
    }, 280)

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [query])

  // Notes close in meaning follow the ones that contain the words, once typing has paused.
  useEffect(() => {
    setMeaningResults([])
    const text = query.trim()
    if (text.length < 3 || useRegex || !hasAiConsent) return
    let stale = false
    const timer = setTimeout(async () => {
      const found = await searchByMeaning(text).catch(() => [])
      if (!stale) setMeaningResults(found)
    }, 700)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [query, useRegex, hasAiConsent])

  const results = useMemo(() => {
    const known = new Set(wordResults.map((note) => note.id))
    const others = meaningResults.filter((note) => !known.has(note.id))
    return [...wordResults, ...others.slice(0, MAX_MEANING_ROWS)]
  }, [wordResults, meaningResults])

  // AI overview: on demand only (it sends note excerpts to the AI provider).
  useEffect(() => {
    setOverview(null)
    setOverviewLoading(false)
  }, [query])

  const requestOverview = useCallback(async () => {
    if (!query.trim() || results.length === 0) return
    if (!hasAiConsent) {
      await requestAiConsent()
      return
    }
    setOverviewLoading(true)
    try {
      const topResults = results.slice(0, 5).map((r) => ({
        title: r.title || t('notes.untitled'),
        snippet:
          r.content
            ?.replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 400) || '',
      }))
      const res = await fetch('/api/ai/search-overview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: query.trim(), results: topResults }),
      })
      const data = await res.json()
      setOverview(data.hasRelevantInfo ? data.answer : t('searchModal.aiNoAnswer'))
    } catch {
      setOverview(null)
    } finally {
      setOverviewLoading(false)
    }
  }, [query, results, hasAiConsent, requestAiConsent, t])

  const listRef = useRef<HTMLDivElement>(null)
  const canAskOverview =
    !overviewLoading && !overview && results.length > 0 && query.trim().length > 0

  // Reset selected index when results change
  useEffect(() => {
    setSelectedIndex(0)
  }, [wordResults, query])

  // Build SearchMatch list from results for the left panel
  const filteredMatches = useMemo((): SearchMatch[] => {
    if (!query.trim() || results.length === 0) return []

    // A line matches when it contains every query word (accents ignored), or the regex in regex mode.
    const wordRegexes = (() => {
      try {
        const flag = caseSensitive ? '' : 'i'
        if (useRegex) return [new RegExp(query, flag)]
        const words = queryWords(query)
        return words.length
          ? words.map((w) => new RegExp(accentTolerant(w), flag))
          : [new RegExp(escapeRegExp(query), flag)]
      } catch {
        return null
      }
    })()

    if (!wordRegexes) return []
    const matchesQuery = (text: string) => wordRegexes.every((re) => re.test(text))

    const matches: SearchMatch[] = []

    const wordIds = new Set(wordResults.map((note) => note.id))

    results.forEach((note) => {
      const byMeaning = !wordIds.has(note.id)
      const countBefore = matches.length
      // Where the note is, without repeating its title ("Clients / Atelier Dupont", "Inbox").
      const fullPath = getNotebookPath(note.notebookId) || t('sidebar.inbox')
      const noteNotebook = note.notebookId
        ? notebooks.find((n) => n.id === note.notebookId)
        : undefined
      const hue = noteNotebook ? getNotebookHue(noteNotebook) : INBOX_HUE

      // 1. Title match
      if (note.title && matchesQuery(note.title)) {
        matches.push({
          id: `${note.id}-title`,
          noteId: note.id,
          noteTitle: note.title || t('notes.untitled'),
          path: fullPath,
          hue,
          type: 'document',
          text: note.title ?? '',
          matchedText: note.title ?? '',
          lineIndex: -1,
          byMeaning,
        })
      }

      // 2. Content match — strip HTML, split by lines
      if (note.content) {
        noteLines(note.content).forEach((line, index) => {
          const trimmed = line.trim()

          // Many notes start with their own title: it is already in the list.
          if (trimmed.replace(/^#+\s*/, '') === note.title?.trim()) return
          if (!matchesQuery(trimmed)) return

          let type: 'heading' | 'paragraph' | 'list' = 'paragraph'
          let headingLevel: number | undefined
          let displayVal = trimmed.slice(0, 120)

          if (/^#{1,6}\s/.test(trimmed)) {
            type = 'heading'
            const m = trimmed.match(/^(#{1,6})\s+(.+)$/)
            if (m) {
              headingLevel = m[1].length
              displayVal = m[2]
            }
          } else if (/^[-*+]\s+/.test(trimmed) || /^\d+\.\s+/.test(trimmed)) {
            type = 'list'
            displayVal = trimmed.replace(/^[-*+\d.]+\s+/, '').slice(0, 120)
          }

          matches.push({
            id: `${note.id}-line-${index}`,
            noteId: note.id,
            noteTitle: note.title || t('notes.untitled'),
            path: fullPath,
            hue,
            type,
            headingLevel,
            text: trimmed,
            matchedText: displayVal,
            lineIndex: index,
            byMeaning,
          })
        })
      }

      // 3. The words are spread over several lines, or the note is only close in meaning:
      // show the line that holds the most of them.
      if (matches.length === countBefore && !useRegex && !caseSensitive) {
        const lines = noteLines(note.content ?? '')
        const counts = lines.map((line) => wordRegexes.filter((re) => re.test(line)).length)
        const best = Math.max(0, counts.indexOf(Math.max(...counts)))
        const line = lines[best]?.trim() ?? ''
        matches.push({
          id: `${note.id}-best`,
          noteId: note.id,
          noteTitle: note.title || t('notes.untitled'),
          path: fullPath,
          hue,
          type: line ? 'paragraph' : 'document',
          text: line,
          matchedText: line.slice(0, 120),
          lineIndex: best,
          byMeaning,
        })
      }
    })

    // A note whose title and text both match is one result: its row already shows the title, so the
    // title alone is not repeated above the line that was found.
    const withLine = new Set(matches.filter((m) => m.lineIndex >= 0).map((m) => m.noteId))
    return matches.filter((m) => m.lineIndex >= 0 || !withLine.has(m.noteId)).slice(0, 200) // capped for performance
  }, [results, wordResults, query, useRegex, caseSensitive, getNotebookPath, notebooks, t])

  // Empty query: the notes opened last come first (the one on screen is left out).
  const recentNotes = useRecentNotes()
  const openNoteId = useMemo(
    () =>
      isOpen && typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('openNote')
        : null,
    [isOpen],
  )
  const recentRows = useMemo((): RecentRow[] => {
    if (query.trim()) return []
    return recentNotes
      .filter((r) => r.id !== openNoteId)
      .slice(0, MAX_RECENT_ROWS)
      .map((r) => {
        const nb = r.notebookId ? notebooks.find((n) => n.id === r.notebookId) : undefined
        return {
          id: r.id,
          notebookId: r.notebookId,
          title: r.title || t('notes.untitled'),
          path: nb ? getNotebookPath(nb.id) : t('sidebar.inbox'),
          notebookName: nb ? nb.name : t('sidebar.inbox'),
          hue: nb ? getNotebookHue(nb) : INBOX_HUE,
        }
      })
  }, [query, recentNotes, openNoteId, notebooks, getNotebookPath, t])

  // One list for the keyboard: recent notes, commands, then note matches, then "create a note".
  const recentCount = recentRows.length
  const matchOffset = recentCount + topCommands.length
  const totalItems = matchOffset + filteredMatches.length + (createCommand ? 1 : 0)
  const activeRecent: RecentRow | null =
    selectedIndex < recentCount ? (recentRows[selectedIndex] ?? null) : null
  const activeCommand: PaletteCommand | null =
    selectedIndex >= recentCount && selectedIndex < matchOffset
      ? (topCommands[selectedIndex - recentCount] ?? null)
      : createCommand && selectedIndex === matchOffset + filteredMatches.length
        ? createCommand
        : null
  // Active match for preview panel
  const activeMatch =
    activeCommand || activeRecent || selectedIndex < matchOffset
      ? undefined
      : filteredMatches[selectedIndex - matchOffset]

  // Count distinct notes in results
  const docMatchesCount = useMemo(() => {
    return new Set(filteredMatches.map((m) => m.noteId)).size
  }, [filteredMatches])

  // Preview panel: highlighted context around the matched line
  const highlightedPreview = useMemo(() => {
    if (!activeMatch) return null
    const currentNote = results.find((n) => n.id === activeMatch.noteId)
    if (!currentNote) return null
    if (!query.trim())
      return (
        <p className="text-[13px] leading-relaxed text-muted-foreground">
          {htmlToBlockText(currentNote.content).slice(0, 500)}
        </p>
      )

    try {
      // Fixed flag for preview highlights
      const flag = caseSensitive ? 'g' : 'gi'
      const highlightRegex = new RegExp(`(${highlightPattern(query, useRegex)})`, flag)

      const lines = noteLines(currentNote.content)

      const targetIndex = activeMatch.lineIndex >= 0 ? activeMatch.lineIndex : 0
      const startLine = Math.max(0, targetIndex - 2)
      const endLine = Math.min(lines.length - 1, targetIndex + 6)

      return (
        <div className="space-y-0.5">
          {startLine > 0 && <div className="ps-9 py-0.5 text-xs text-faint-foreground">…</div>}
          {lines.slice(startLine, endLine + 1).map((line, idx) => {
            const absoluteIdx = startLine + idx
            const isMatchLine = absoluteIdx === targetIndex
            highlightRegex.lastIndex = 0
            const hasMatch = highlightRegex.test(line)
            highlightRegex.lastIndex = 0
            const segments = line.split(highlightRegex)

            return (
              <div
                key={absoluteIdx}
                className={`flex items-start gap-3 rounded-md py-1 pe-2 ps-1.5 text-sm leading-relaxed ${
                  isMatchLine
                    ? 'bg-card shadow-[0_1px_2px_rgb(36_30_24/0.06)] dark:bg-accent'
                    : 'text-muted-foreground'
                }`}
              >
                <span className="mt-px w-6 shrink-0 select-none text-end font-mono text-xs tabular-nums text-muted-foreground">
                  {absoluteIdx + 1}
                </span>
                <span className="min-w-0 break-words text-body-ink">
                  {hasMatch
                    ? segments.map((seg, sIdx) => {
                        highlightRegex.lastIndex = 0
                        const isMatch = highlightRegex.test(seg)
                        return isMatch ? (
                          <mark
                            key={sIdx}
                            className="rounded-[3px] bg-primary/15 px-0.5 font-medium text-foreground"
                          >
                            {seg}
                          </mark>
                        ) : (
                          seg
                        )
                      })
                    : line}
                </span>
              </div>
            )
          })}
          {endLine < lines.length - 1 && (
            <div className="ps-9 py-0.5 text-xs text-faint-foreground">…</div>
          )}
        </div>
      )
    } catch {
      return (
        <p className="text-[13px] leading-relaxed text-muted-foreground">
          {htmlToBlockText(currentNote.content).slice(0, 600)}
        </p>
      )
    }
  }, [activeMatch, results, query, useRegex, caseSensitive])

  // Row highlight renderer
  const renderHighlightedRow = (text: string) => {
    if (!query.trim()) return <span className="truncate">{text}</span>
    try {
      // Fixed: caseSensitive → 'g', insensitive → 'gi'
      const flag = caseSensitive ? 'g' : 'gi'
      const regex = new RegExp(`(${highlightPattern(query, useRegex)})`, flag)
      const segments = text.split(regex)
      return (
        <span className="truncate">
          {segments.map((seg, i) => {
            regex.lastIndex = 0
            return regex.test(seg) ? (
              <mark
                key={i}
                className="rounded-[3px] bg-primary/15 px-0.5 font-medium text-foreground"
              >
                {seg}
              </mark>
            ) : (
              seg
            )
          })}
        </span>
      )
    } catch {
      return <span className="truncate">{text}</span>
    }
  }

  // Keyboard navigation + focus trap
  const modalRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      // The "Options" menu is open: its keys belong to it.
      if (document.querySelector('[data-slot="dropdown-menu-content"]')) return
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      } else if (e.key === 'Tab' && modalRef.current) {
        const focusable = modalRef.current.querySelectorAll<HTMLElement>(
          'button, a, input, [tabindex]:not([tabindex="-1"])',
        )
        if (focusable.length === 0) return
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        setSelectedIndex((p) => Math.min(p + 1, totalItems - 1))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setSelectedIndex((p) => Math.max(p - 1, 0))
      } else if (e.key === 'Enter') {
        if (e.isComposing) return
        e.preventDefault()
        if (activeCommand) void activeCommand.run()
        else if (activeRecent) openRecent(activeRecent)
        else if (activeMatch) openNoteFromSearch(activeMatch.noteId)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [
    isOpen,
    totalItems,
    activeCommand,
    activeRecent,
    activeMatch,
    onClose,
    openNoteFromSearch,
    openRecent,
  ])

  // Save/remove query from localStorage
  const handleSaveQuery = () => {
    if (!query.trim()) return
    setSavedQueries((prev) => {
      const next = prev.includes(query.trim()) ? prev : [...prev.slice(-9), query.trim()]
      try {
        localStorage.setItem('memento-search-saved', JSON.stringify(next))
      } catch {
        // blocked or full storage: the search stays saved for this visit only
      }
      return next
    })
  }
  const handleRemoveQuery = () => {
    setSavedQueries((prev) => {
      const next = prev.filter((q) => q !== query.trim())
      try {
        localStorage.setItem('memento-search-saved', JSON.stringify(next))
      } catch {
        // blocked or full storage: the search stays saved for this visit only
      }
      return next
    })
  }

  /** AI commands carry the AI colour, everything else stays neutral. */
  const isAiCommand = (cmd: PaletteCommand) => cmd.id === 'ask-ai'

  const renderCommandRow = (cmd: PaletteCommand, index: number) => {
    const isSelected = index === selectedIndex
    const Icon = cmd.icon
    const ai = isAiCommand(cmd)
    return (
      <button
        key={cmd.id}
        type="button"
        onMouseEnter={() => setSelectedIndex(index)}
        onClick={() => void cmd.run()}
        className={cn(
          'flex h-10 w-full items-center gap-3 rounded-lg px-3 text-start transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          ai ? 'text-ai' : 'text-foreground',
          isSelected && (ai ? 'bg-ai-soft' : 'bg-accent'),
        )}
      >
        <Icon
          size={16}
          className={cn('shrink-0', ai ? 'text-ai' : 'text-muted-foreground')}
          aria-hidden
        />
        <span className="flex-1 truncate text-sm">{cmd.label}</span>
        {/* Shortcut of the active row: Enter */}
        <kbd
          className={cn(
            'inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-md border px-1 font-mono text-xs transition-opacity duration-100',
            ai ? 'border-ai/25 text-ai' : 'border-border text-muted-foreground',
            isSelected ? 'opacity-100' : 'opacity-0',
          )}
          aria-hidden
        >
          ↵
        </kbd>
      </button>
    )
  }

  if (!isOpen) return null

  return (
    <div
      ref={modalRef}
      className="fixed inset-0 z-[200] flex items-start justify-center bg-black/25 p-3 pt-[8vh] select-none dark:bg-black/55 sm:p-6 sm:pt-[10vh]"
      role="dialog"
      aria-modal="true"
      aria-label={t('searchModal.ariaLabel')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.98, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.98, y: 8 }}
        transition={{ duration: 0.15 }}
        // White card, soft warm shadow.
        className="flex h-[min(620px,84vh)] w-full max-w-[860px] flex-col overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-[0_28px_70px_-24px_rgb(36_30_24/0.38),0_2px_8px_-2px_rgb(36_30_24/0.08)] dark:shadow-[0_28px_70px_-24px_rgb(0_0_0/0.75),0_2px_8px_-2px_rgb(0_0_0/0.4)]"
      >
        {/* Search bar */}
        <div className="flex shrink-0 flex-col gap-2 border-b border-border">
          <div className="relative flex items-center">
            <Search
              size={18}
              className="pointer-events-none absolute start-5 top-1/2 shrink-0 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('searchModal.placeholder')}
              aria-label={t('searchModal.placeholder')}
              className="h-[60px] w-full bg-transparent ps-[52px] pe-32 text-[17px] text-foreground outline-none placeholder:text-muted-foreground"
            />
            <div className="absolute end-3 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
              {query.trim() && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className={cn(
                        'flex h-6 select-none items-center gap-1 rounded-md px-1.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        caseSensitive || useRegex
                          ? 'bg-muted text-foreground'
                          : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                      )}
                    >
                      <SlidersHorizontal size={12} aria-hidden />
                      {t('searchModal.options')}
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="z-[210] w-56">
                    <DropdownMenuCheckboxItem
                      checked={caseSensitive}
                      onCheckedChange={(v) => setCaseSensitive(v === true)}
                    >
                      {t('searchModal.caseSensitive')}
                    </DropdownMenuCheckboxItem>
                    <DropdownMenuCheckboxItem
                      checked={useRegex}
                      onCheckedChange={(v) => setUseRegex(v === true)}
                    >
                      {t('searchModal.regexMode')}
                    </DropdownMenuCheckboxItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              <button
                onClick={onClose}
                aria-label={t('searchModal.hintClose')}
                title={t('searchModal.hintClose')}
                className="flex size-6 items-center justify-center rounded-md text-faint-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X size={14} />
              </button>
            </div>
          </div>

          {/* Saved queries */}
          {savedQueries.length > 0 && (
            <div className="-mt-1 flex items-center gap-2 px-5 pb-3 text-xs text-muted-foreground">
              <span>{t('searchModal.favorites')}</span>
              <div className="flex flex-wrap gap-1.5">
                {savedQueries.map((sq) => (
                  <button
                    key={sq}
                    onClick={() => setQuery(sq)}
                    className={`rounded-full px-2.5 py-0.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      query === sq
                        ? 'bg-foreground text-background'
                        : 'bg-muted text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {sq}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Status bar */}
        <div className="flex h-9 shrink-0 items-center justify-between gap-3 border-b border-border px-4">
          <div className="flex min-w-0 items-center gap-2">
            <div className="hidden items-center sm:flex">
              <button
                disabled={filteredMatches.length === 0}
                onClick={() => setSelectedIndex((p) => Math.max(0, p - 1))}
                aria-label={t('general.previous')}
                className="flex size-6 items-center justify-center rounded-md text-faint-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-40"
              >
                <ChevronLeft size={13} className="rtl:-scale-x-100" />
              </button>
              <span className="px-1 font-mono text-xs tabular-nums text-muted-foreground" dir="ltr">
                {activeMatch
                  ? `${selectedIndex - matchOffset + 1}/${filteredMatches.length}`
                  : filteredMatches.length > 0
                    ? `—/${filteredMatches.length}`
                    : '—'}
              </span>
              <button
                disabled={filteredMatches.length === 0}
                onClick={() => setSelectedIndex((p) => Math.min(totalItems - 1, p + 1))}
                aria-label={t('general.next')}
                className="flex size-6 items-center justify-center rounded-md text-faint-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-40"
              >
                <ChevronRight size={13} className="rtl:-scale-x-100" />
              </button>
            </div>
            <span className="truncate text-xs text-muted-foreground">
              {isLoading
                ? t('searchModal.searching')
                : filteredMatches.length > 0
                  ? t('searchModal.occurrencesIn', {
                      occurrences: tp('searchModal.occurrencesCount', filteredMatches.length),
                      notes: tp('searchModal.notesCount', docMatchesCount),
                    })
                  : query.trim()
                    ? t('searchModal.noResults')
                    : t('searchModal.typeToSearch')}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            {query.trim() && (
              <button
                onClick={savedQueries.includes(query.trim()) ? handleRemoveQuery : handleSaveQuery}
                className="hidden rounded-sm text-xs text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:inline"
              >
                {savedQueries.includes(query.trim())
                  ? t('searchModal.unsaveQuery')
                  : t('searchModal.saveQuery')}
              </button>
            )}
          </div>
        </div>

        {/* Dual panel */}
        <div className="flex-1 flex overflow-hidden">
          {/* Left — results list */}
          <div className="flex h-full w-full flex-col overflow-hidden border-border md:w-[44%] md:border-e">
            <div ref={listRef} className="flex-1 space-y-px overflow-y-auto p-2">
              {(overviewLoading || overview) && (
                <div
                  className="mb-2 rounded-xl border border-ai/15 bg-ai-soft px-3.5 py-3"
                  dir="auto"
                >
                  <div className="flex items-center gap-1.5 mb-1.5">
                    <Sparkles size={13} className="text-ai" aria-hidden />
                    <span className="text-xs font-medium text-ai">
                      {overviewLoading ? t('searchModal.aiAnalysis') : t('searchModal.aiResponse')}
                    </span>
                  </div>
                  {overviewLoading ? (
                    <div className="flex items-center gap-2">
                      <Loader2
                        size={12}
                        className="animate-spin text-ai motion-reduce:animate-none"
                      />
                      <span className="text-xs text-muted-foreground">
                        {t('searchModal.resultsSummary')}
                      </span>
                    </div>
                  ) : (
                    <p className="font-serif text-[15px] leading-[1.5] text-foreground">
                      {overview}
                    </p>
                  )}
                </div>
              )}
              {recentRows.length > 0 && (
                <div className="mb-1">
                  <p className="px-3 pt-2 pb-1.5 text-xs font-medium text-muted-foreground">
                    {t('editorNav.recent')}
                  </p>
                  {recentRows.map((row, i) => {
                    const isSelected = i === selectedIndex
                    return (
                      <button
                        key={row.id}
                        type="button"
                        onMouseEnter={() => setSelectedIndex(i)}
                        onClick={() => openRecent(row)}
                        className={cn(
                          'flex h-10 w-full items-center gap-3 rounded-lg px-3 text-start transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                          isSelected && 'bg-accent',
                        )}
                      >
                        <span
                          aria-hidden
                          className="size-2 shrink-0 rounded-[3px]"
                          style={{ background: row.hue.solid }}
                        />
                        <span
                          className="min-w-0 flex-1 truncate text-sm text-foreground"
                          dir="auto"
                        >
                          {row.title}
                        </span>
                        <span
                          className="max-w-[40%] shrink-0 truncate text-xs text-muted-foreground"
                          dir="auto"
                        >
                          {row.notebookName}
                        </span>
                        <kbd
                          className={cn(
                            'inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-md border border-border px-1 font-mono text-xs text-muted-foreground transition-opacity duration-100',
                            isSelected ? 'opacity-100' : 'opacity-0',
                          )}
                          aria-hidden
                        >
                          ↵
                        </kbd>
                      </button>
                    )
                  })}
                </div>
              )}
              {topCommands.length > 0 && (
                <div className="mb-1">
                  <p className="px-3 pt-2 pb-1.5 text-xs font-medium text-muted-foreground">
                    {t('searchModal.commandsTitle')}
                  </p>
                  {topCommands.map((cmd, i) => renderCommandRow(cmd, recentCount + i))}
                </div>
              )}
              {filteredMatches.some((m) => !m.byMeaning) && topCommands.length > 0 && (
                <p className="px-3 pt-4 pb-1.5 text-xs font-medium text-muted-foreground">
                  {t('searchModal.notesTitle')}
                </p>
              )}
              {filteredMatches.map((m, idx) => {
                const isSelected = idx + matchOffset === selectedIndex
                const previous = filteredMatches[idx - 1]
                const startsMeaning = m.byMeaning && !previous?.byMeaning
                // Several lines of one note: its title and notebook show once, on the first.
                const sameNote = previous?.noteId === m.noteId
                return (
                  <Fragment key={m.id}>
                    {startsMeaning && (
                      <p className="px-3 pt-4 pb-1.5 text-xs font-medium text-muted-foreground">
                        {t('searchModal.byMeaning')}
                      </p>
                    )}
                    <div
                      onClick={() => setSelectedIndex(idx + matchOffset)}
                      onDoubleClick={() => {
                        openNoteFromSearch(m.noteId)
                      }}
                      className={cn(
                        'relative flex cursor-pointer select-none flex-col gap-1 rounded-lg px-3 py-2.5 text-start transition-colors duration-100',
                        isSelected ? 'bg-accent' : 'hover:bg-accent/50',
                      )}
                    >
                      {/* Serif title, preceded by the notebook's dot */}
                      {!sameNote && (
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            aria-hidden
                            className="size-2 shrink-0 rounded-[3px]"
                            style={{ background: m.hue.solid }}
                          />
                          <span
                            className="min-w-0 truncate font-serif text-[17px] leading-[1.25] text-foreground"
                            dir="auto"
                          >
                            {m.noteTitle}
                          </span>
                        </div>
                      )}
                      {m.type !== 'document' && (
                        <div
                          className="flex min-w-0 items-baseline gap-1.5 ps-[18px] text-[13px] leading-snug text-body-ink"
                          dir="auto"
                        >
                          {m.type === 'heading' && (
                            <span className="shrink-0 font-mono text-xs text-muted-foreground">
                              H{m.headingLevel ?? ''}
                            </span>
                          )}
                          {m.type === 'list' && (
                            <span className="shrink-0 text-muted-foreground" aria-hidden>
                              •
                            </span>
                          )}
                          {renderHighlightedRow(m.matchedText)}
                        </div>
                      )}
                      {!sameNote && (
                        <div
                          className="truncate ps-[18px] text-xs text-muted-foreground"
                          dir="auto"
                        >
                          {m.path}
                        </div>
                      )}
                    </div>
                  </Fragment>
                )
              })}

              {createCommand && !isLoading && (
                <div className="mt-1">
                  {renderCommandRow(createCommand, matchOffset + filteredMatches.length)}
                </div>
              )}

              {!isLoading && totalItems === 0 && (
                <div className="flex flex-col items-center justify-center p-6 pt-20 text-center">
                  <p className="max-w-xs font-serif text-lg text-muted-foreground">
                    {query.trim() ? t('searchModal.noMatch') : t('searchModal.typeForResults')}
                  </p>
                </div>
              )}

              {isLoading && (
                <div className="flex items-center justify-center pt-20">
                  <div className="size-4 animate-spin rounded-full border-2 border-border border-t-muted-foreground motion-reduce:animate-none" />
                </div>
              )}
            </div>

            {/* AI overview, on demand: under the results, always in sight */}
            {canAskOverview && (
              <div className="shrink-0 border-t border-border p-2">
                <button
                  type="button"
                  onClick={() => {
                    listRef.current?.scrollTo({ top: 0 })
                    void requestOverview()
                  }}
                  className="flex min-h-9 w-full items-center gap-3 rounded-lg px-3 py-1.5 text-start text-[13px] leading-snug text-ai transition-colors hover:bg-ai-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Sparkles size={16} className="shrink-0" aria-hidden />
                  <span className="min-w-0">{t('searchModal.askAi')}</span>
                </button>
              </div>
            )}
          </div>

          {/* Right — preview panel (hidden on phones: the list takes the full width) */}
          <div className="hidden h-full flex-1 flex-col overflow-hidden bg-surface-subtle md:flex">
            {activeCommand ? (
              <div className="flex flex-1 flex-col items-start justify-center p-10">
                <activeCommand.icon
                  size={20}
                  className={cn(
                    'mb-4',
                    isAiCommand(activeCommand) ? 'text-ai' : 'text-muted-foreground',
                  )}
                  aria-hidden
                />
                <p
                  className="font-serif text-[28px] font-normal leading-[1.15] tracking-[-0.015em] text-foreground"
                  dir="auto"
                >
                  {activeCommand.label}
                </p>
                <p className="mt-2 max-w-xs text-sm leading-relaxed text-body-ink" dir="auto">
                  {activeCommand.description}
                </p>
                <button
                  type="button"
                  onClick={() => void activeCommand.run()}
                  className={cn(
                    'mt-6 inline-flex h-[34px] items-center gap-2 rounded-full px-4 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    isAiCommand(activeCommand)
                      ? 'border border-ai/20 bg-ai-soft text-ai hover:border-ai/35'
                      : 'bg-foreground text-background hover:bg-foreground/85',
                  )}
                >
                  <span>
                    {activeCommand.kind === 'create'
                      ? t('searchModal.runCreate')
                      : t('searchModal.runOpen')}
                  </span>
                  <kbd className="font-mono text-xs opacity-70" aria-hidden>
                    ↵
                  </kbd>
                </button>
              </div>
            ) : activeRecent ? (
              <SearchRecentPreview
                key={activeRecent.id}
                noteId={activeRecent.id}
                title={activeRecent.title}
                path={activeRecent.path}
                hue={activeRecent.hue}
                onOpen={() => openRecent(activeRecent)}
              />
            ) : activeMatch ? (
              <div className="flex flex-1 flex-col overflow-hidden">
                <div className="flex flex-1 flex-col overflow-hidden px-7 pt-7">
                  <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                    <span
                      aria-hidden
                      className="size-2 shrink-0 rounded-[3px]"
                      style={{ background: activeMatch.hue.solid }}
                    />
                    <span className="truncate" dir="auto">
                      {activeMatch.path}
                    </span>
                  </div>
                  <h4
                    className="mt-2 font-serif text-[28px] font-normal leading-[1.15] tracking-[-0.015em] text-foreground"
                    dir="auto"
                  >
                    {activeMatch.noteTitle}
                  </h4>

                  <div
                    className="mt-5 min-h-0 flex-1 overflow-y-auto border-t border-border pt-4 pb-4"
                    dir="auto"
                  >
                    {highlightedPreview}
                  </div>
                </div>

                <div className="flex shrink-0 items-center justify-end border-t border-border px-5 py-3">
                  <button
                    onClick={() => {
                      openNoteFromSearch(activeMatch.noteId)
                    }}
                    className="inline-flex h-[34px] items-center gap-2 rounded-full bg-foreground px-4 text-[13px] font-medium text-background transition-colors hover:bg-foreground/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span>{t('searchModal.openInEditor')}</span>
                    <kbd className="font-mono text-xs opacity-70" aria-hidden>
                      ↵
                    </kbd>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
                <p className="font-serif text-xl text-foreground">
                  {t('searchModal.documentPreview')}
                </p>
                <p className="mt-1 max-w-xs text-[13px] text-muted-foreground">
                  {t('searchModal.selectResultToPreview')}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Footer keyboard hints (no keyboard on phones) */}
        <div className="hidden h-10 shrink-0 items-center justify-between border-t border-border px-5 md:flex">
          <div className="flex items-center gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-border bg-background px-1 font-mono text-xs text-muted-foreground">
                ↑↓
              </kbd>
              {t('searchModal.hintNavigate')}
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-border bg-background px-1 font-mono text-xs text-muted-foreground">
                {t('searchModal.keyEnter')}
              </kbd>
              {t('searchModal.hintOpen')}
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-border bg-background px-1 font-mono text-xs text-muted-foreground">
                {t('searchModal.keyEscape')}
              </kbd>
              {t('searchModal.hintClose')}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span>{t('searchModal.title')}</span>
            <kbd
              className="inline-flex h-5 items-center rounded border border-border bg-background px-1 font-mono text-xs text-muted-foreground"
              dir="ltr"
            >
              {shortcutLabel}
            </kbd>
          </div>
        </div>
      </motion.div>
    </div>
  )
}
