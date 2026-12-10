import { useCallback, useEffect, useState } from 'react'

export type Feedback = ReturnType<typeof useFeedback>

/** Mensajes de éxito/error que se ocultan solos a los pocos segundos. */
export function useFeedback() {
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!message && !error) return
    const timer = window.setTimeout(() => {
      setMessage('')
      setError('')
    }, 4200)
    return () => window.clearTimeout(timer)
  }, [message, error])

  const clear = useCallback(() => {
    setMessage('')
    setError('')
  }, [])

  const success = useCallback((text: string) => {
    setError('')
    setMessage(text)
  }, [])

  const fail = useCallback((text: string) => {
    setMessage('')
    setError(text)
  }, [])

  return { message, error, success, fail, clear, setMessage, setError }
}
