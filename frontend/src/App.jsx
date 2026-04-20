import { useState, useEffect } from 'react'
import axios from 'axios'
import UploadForm from './components/UploadForm'
import Dashboard from './components/Dashboard'
import './App.css'

function App() {
  const [tasks, setTasks] = useState([])
  const [stats, setStats] = useState({ queued: 0, processing: 0, completed: 0 })
  const [loading, setLoading] = useState(false)

  // Fetch stats periodically
  useEffect(() => {
    const fetchStats = async () => {
      try {
        const response = await axios.get(`${import.meta.env.VITE_API_URL || 'http://localhost:4000'}/api/stats`)
        setStats(response.data)
      } catch (error) {
        console.error('Error fetching stats:', error)
      }
    }

    fetchStats()
    const interval = setInterval(fetchStats, 5000)
    return () => clearInterval(interval)
  }, [])

  const handleUpload = (taskId) => {
    setTasks([
      {
        taskId,
        status: 'queued',
        submittedAt: new Date(),
        result: null,
      },
      ...tasks,
    ])
  }

  const handleTaskUpdate = (taskId, updates) => {
    setTasks(tasks.map(task =>
      task.taskId === taskId ? { ...task, ...updates } : task
    ))
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-600 via-purple-500 to-pink-600">
      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Header */}
        <header className="text-center mb-12">
          <h1 className="text-4xl font-bold text-white mb-2">
            🔍 Deepfake Detection System
          </h1>
          <p className="text-purple-100 text-lg">
            Distributed Task Processing with Real-Time Updates
          </p>
        </header>

        {/* Stats Bar */}
        <div className="grid grid-cols-3 gap-4 mb-8">
          <div className="bg-white/10 backdrop-blur-md rounded-lg p-6 text-white border border-white/20">
            <div className="text-3xl font-bold">{stats.queued}</div>
            <div className="text-white/70">Tasks Queued</div>
          </div>
          <div className="bg-white/10 backdrop-blur-md rounded-lg p-6 text-white border border-white/20">
            <div className="text-3xl font-bold">{stats.processing}</div>
            <div className="text-white/70">Processing</div>
          </div>
          <div className="bg-white/10 backdrop-blur-md rounded-lg p-6 text-white border border-white/20">
            <div className="text-3xl font-bold">{stats.completed}</div>
            <div className="text-white/70">Completed</div>
          </div>
        </div>

        {/* Main Content */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Upload Section */}
          <div>
            <UploadForm onUpload={handleUpload} onTaskUpdate={handleTaskUpdate} />
          </div>

          {/* Dashboard Section */}
          <div>
            <Dashboard tasks={tasks} onTaskUpdate={handleTaskUpdate} />
          </div>
        </div>
      </div>
    </div>
  )
}

export default App
