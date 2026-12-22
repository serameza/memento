/// <reference types="@types/dom-speech-recognition" />
'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useLanguage } from '@/lib/i18n'

type VoiceState = 'idle' | 'listening' | 'processing' | 'error'

interface UseVoiceTranscriptionOptions {
  onTranscript: (text: string) => void
  onError?: (message: string) => void
  lang?: string
}

export function useVoiceTranscription({
  onTranscript,
  onError,
  lang = 'fr-FR',
}: UseVoiceTranscriptionOptions) {
  const { t } = useLanguage()
  const [state, setState] = useState<VoiceState>('idle')
  const recognitionRef = useRef<SpeechRecognition | null>(null)
  const accumulatedRef = useRef<string>('')

  const isSupported =
    typeof window !== 'undefined' &&
    ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window)

  const start = useCallback(() => {
    if (!isSupported) {
      onError?.(t('editor.voiceUnsupported'))
      setState('error')
      return
    }

    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    const rec: SpeechRecognition = new SR()
    rec.lang = lang
    rec.continuous = true
    rec.interimResults = false
    accumulatedRef.current = ''

    rec.onstart = () => setState('listening')

    rec.onresult = (event: SpeechRecognitionEvent) => {
      let transcript = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) {
          transcript += event.results[i][0].transcript
        }
      }
      if (transcript) accumulatedRef.current += (accumulatedRef.current ? ' ' : '') + transcript
    }

    rec.onerror = (event: SpeechRecognitionErrorEvent) => {
      // "not-allowed" (microphone refused), "aborted" and "no-speech" are normal outcomes,
      // not application errors
      const benign =
        event.error === 'not-allowed' || event.error === 'aborted' || event.error === 'no-speech'
      if (!benign) {
        console.warn('[voice] SpeechRecognition error:', event.error)
      }
      if (event.error === 'not-allowed') {
        onError?.(t('editor.voiceMicDenied'))
        setState('idle')
        return
      }
      if (event.error === 'aborted' || event.error === 'no-speech') {
        setState('idle')
        return
      }
      onError?.(t('editor.voiceError', { code: event.error }))
      setState('error')
    }

    rec.onend = () => {
      setState('idle')
      if (accumulatedRef.current.trim()) {
        onTranscript(accumulatedRef.current.trim())
        accumulatedRef.current = ''
      }
    }

    recognitionRef.current = rec
    rec.start()
  }, [isSupported, lang, onTranscript, onError, t])

  const stop = useCallback(() => {
    recognitionRef.current?.stop()
    recognitionRef.current = null
  }, [])

  const toggle = useCallback(() => {
    if (state === 'listening') {
      stop()
    } else {
      start()
    }
  }, [state, start, stop])

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop()
    }
  }, [])

  return { state, toggle, start, stop, isSupported }
}
