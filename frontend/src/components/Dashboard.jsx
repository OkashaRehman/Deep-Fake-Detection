import { useEffect } from 'react'
import useTaskStatus from '../hooks/useTaskStatus'

export default function Dashboard({ tasks, onTaskUpdate }) {
  return (
    <div className="bg-white/10 backdrop-blur-md rounded-lg p-8 border border-white/20">
      <h2 className="text-2xl font-bold text-white mb-6">
        Task Dashboard ({tasks.length})
      </h2>

      {tasks.length === 0 ? (
        <div className="text-center py-12 text-white/60">
          <div className="text-4xl mb-2">📋</div>
          <p>No tasks yet. Upload an image to get started!</p>
        </div>
      ) : (
        <div className="space-y-4 max-h-96 overflow-y-auto">
          {tasks.map((task) => (
            <TaskCard
              key={task.taskId}
              task={task}
              onUpdate={onTaskUpdate}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function TaskCard({ task, onUpdate }) {
  const { status, result, error } = useTaskStatus(task.taskId)

  // Update parent when status changes
  useEffect(() => {
    if (status || result || error) {
      onUpdate(task.taskId, { status, result, error })
    }
  }, [status, result, error, task.taskId, onUpdate])

  const statusColor = {
    queued: 'bg-gray-500',
    active: 'bg-yellow-500',
    completed: 'bg-green-500',
    failed: 'bg-red-500',
  }

  const currentStatus = status || task.status

  return (
    <div className="bg-white/5 border border-white/10 rounded-lg p-4 hover:bg-white/10 transition fade-in">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center space-x-3 flex-1">
          {/* Status Badge */}
          <span className={`px-3 py-1 rounded-full text-white text-sm font-semibold ${statusColor[currentStatus] || 'bg-gray-500'} flex items-center space-x-1`}>
            {currentStatus === 'active' && <span className="spinner-small"></span>}
            <span>{currentStatus?.toUpperCase()}</span>
          </span>

          {/* Task ID */}
          <span className="text-white/70 text-sm font-mono">
            {task.taskId.substring(0, 8)}
          </span>
        </div>
      </div>

      {/* Verdict and Confidence */}
      {result && (
        <div className="mt-3 p-3 bg-white/10 rounded-lg">
          <div className="flex items-center justify-between mb-2">
            <span className="text-white font-semibold">
              {result.verdict === 'FAKE' ? '⚠️' : '✅'} {result.verdict}
            </span>
            <span className="text-white/70 text-sm">
              {(result.confidence * 100).toFixed(1)}%
            </span>
          </div>
          <div className="w-full bg-white/10 rounded-full h-2 overflow-hidden">
            <div
              className={`h-full transition-all ${
                result.verdict === 'FAKE' ? 'bg-red-400' : 'bg-green-400'
              }`}
              style={{ width: `${result.confidence * 100}%` }}
            ></div>
          </div>
        </div>
      )}

      {/* Error Message */}
      {error && (
        <div className="mt-2 text-red-300 text-sm">
          ❌ {error}
        </div>
      )}

      {/* Timestamps */}
      <div className="text-white/50 text-xs mt-2 space-y-1">
        <div>Submitted: {new Date(task.submittedAt).toLocaleTimeString()}</div>
        {result?.completedAt && (
          <div>Completed: {new Date(result.completedAt).toLocaleTimeString()}</div>
        )}
      </div>
    </div>
  )
}
