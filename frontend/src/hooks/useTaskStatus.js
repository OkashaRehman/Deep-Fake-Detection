import { useState, useEffect } from 'react'
import { io } from 'socket.io-client'
import axios from 'axios'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000'

export default function useTaskStatus(taskId) {
  const [status, setStatus] = useState(null)
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!taskId) return

    // Connect to WebSocket
    const socket = io(API_URL, {
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      reconnectionAttempts: 5,
    })

    // Subscribe to task updates
    socket.emit('subscribe', taskId)

    // Listen for completion
    socket.on('task:completed', (data) => {
      setStatus('completed')
      setResult(data)
      setError(null)
    })

    // Listen for failure
    socket.on('task:failed', (data) => {
      setStatus('failed')
      setError(data.error)
    })

    // Polling fallback - check status every 3 seconds if no WebSocket update for 10 seconds
    const pollingTimeout = setTimeout(() => {
      startPolling()
    }, 10000)

    const startPolling = async () => {
      const pollInterval = setInterval(async () => {
        try {
          const response = await axios.get(`${API_URL}/api/status/${taskId}`)
          const { status: newStatus, verdict, confidence, completedAt, error: serverError } = response.data

          if (newStatus !== status) {
            setStatus(newStatus)
          }

          if (newStatus === 'completed' && !result) {
            setResult({
              verdict,
              confidence,
              completedAt,
            })
            setError(null)
            clearInterval(pollInterval)
          }

          if (newStatus === 'failed' && !error) {
            setStatus('failed')
            setError(serverError)
            clearInterval(pollInterval)
          }
        } catch (err) {
          console.error('Polling error:', err)
        }
      }, 3000)

      return () => clearInterval(pollInterval)
    }

    // Cleanup
    return () => {
      clearTimeout(pollingTimeout)
      socket.emit('unsubscribe', taskId)
      socket.disconnect()
    }
  }, [taskId])

  return { status, result, error }
}
