import { useState, useRef } from 'react'
import axios from 'axios'

export default function UploadForm({ onUpload, onTaskUpdate }) {
  const [dragActive, setDragActive] = useState(false)
  const [preview, setPreview] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState(null)
  const [progress, setProgress] = useState(0)
  const fileInputRef = useRef(null)

  const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000'

  const handleDrag = (e) => {
    e.preventDefault()
    e.stopPropagation()
    setDragActive(e.type === 'dragenter' || e.type === 'dragover')
  }

  const processFile = (file) => {
    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      setError('Only JPEG and PNG images are allowed')
      return
    }

    if (file.size > 10 * 1024 * 1024) {
      setError('File size must be less than 10MB')
      return
    }

    // Create preview
    const reader = new FileReader()
    reader.onloadend = () => {
      setPreview(reader.result)
      setError(null)
    }
    reader.readAsDataURL(file)

    return file
  }

  const handleDrop = (e) => {
    e.preventDefault()
    e.stopPropagation()
    setDragActive(false)

    const file = e.dataTransfer.files?.[0]
    if (file) {
      processFile(file)
    }
  }

  const handleChange = (e) => {
    const file = e.target.files?.[0]
    if (file) {
      processFile(file)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    if (!preview) {
      setError('Please select an image first')
      return
    }

    setUploading(true)
    setError(null)
    setProgress(0)

    try {
      // Get file from input
      const file = fileInputRef.current?.files?.[0]
      if (!file) {
        setError('File not found')
        return
      }

      const formData = new FormData()
      formData.append('image', file)

      const response = await axios.post(
        `${API_URL}/api/submit`,
        formData,
        {
          headers: {
            'Content-Type': 'multipart/form-data',
          },
          onUploadProgress: (progressEvent) => {
            const percentCompleted = Math.round(
              (progressEvent.loaded * 100) / progressEvent.total
            )
            setProgress(percentCompleted)
          },
        }
      )

      // Task submitted successfully
      const { taskId } = response.data
      onUpload(taskId)

      // Reset form
      setPreview(null)
      setProgress(0)
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    } catch (err) {
      const message = err.response?.data?.error || err.message || 'Upload failed'
      setError(message)
      setProgress(0)
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="bg-white/10 backdrop-blur-md rounded-lg p-8 border border-white/20 fade-in">
      <h2 className="text-2xl font-bold text-white mb-6">Upload Image</h2>

      <form onSubmit={handleSubmit}>
        {/* Drag and Drop Area */}
        {!preview ? (
          <div
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-lg p-12 text-center cursor-pointer transition ${
              dragActive
                ? 'border-white bg-white/10'
                : 'border-white/30 hover:border-white/50'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png"
              onChange={handleChange}
              className="hidden"
              disabled={uploading}
            />

            <div className="text-white">
              <div className="text-4xl mb-2">📁</div>
              <p className="text-lg font-semibold mb-1">
                Drag and drop your image here
              </p>
              <p className="text-white/60">or</p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="mt-3 px-4 py-2 bg-white/20 hover:bg-white/30 rounded-lg transition font-semibold"
              >
                Click to browse
              </button>
              <p className="text-white/50 text-sm mt-4">
                JPEG or PNG • Max 10MB
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Preview */}
            <div className="relative">
              <img
                src={preview}
                alt="Preview"
                className="w-full h-48 object-cover rounded-lg border border-white/20"
              />
              <button
                type="button"
                onClick={() => {
                  setPreview(null)
                  if (fileInputRef.current) fileInputRef.current.value = ''
                }}
                disabled={uploading}
                className="absolute top-2 right-2 bg-red-500 hover:bg-red-600 text-white p-2 rounded-lg transition"
              >
                ✕
              </button>
            </div>

            {/* Progress Bar */}
            {uploading && (
              <div className="w-full bg-white/20 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-green-400 h-full transition-all duration-300"
                  style={{ width: `${progress}%` }}
                ></div>
              </div>
            )}

            {/* Upload Button */}
            <button
              type="submit"
              disabled={uploading}
              className="w-full bg-green-500 hover:bg-green-600 disabled:bg-gray-500 text-white font-bold py-3 rounded-lg transition"
            >
              {uploading ? `Uploading... ${progress}%` : 'Submit for Detection'}
            </button>
          </div>
        )}
      </form>

      {/* Error Message */}
      {error && (
        <div className="mt-4 p-4 bg-red-500/20 border border-red-500/50 rounded-lg text-red-100">
          ⚠️ {error}
        </div>
      )}
    </div>
  )
}
