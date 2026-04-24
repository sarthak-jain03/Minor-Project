import { useState, useEffect } from 'react'

const scenarioLabels = [
  {
    id: 1,
    title: 'Central Block Loss',
    desc: 'A 100×100 central block dropped. Simulates a single burst packet loss localized in a critical area.',
  },
]

const stepLabels = [
  '1. Original Clean Image',
  '2. Dropped Packets (Mask)',
  '3. Received Image (No AI)',
  '4. MAT Reconstructed',
]

export default function ResultsShowcase() {
  const [notebookData, setNotebookData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    fetchNotebookResults()
  }, [])

  const fetchNotebookResults = async () => {
    try {
      setLoading(true)
      const res = await fetch('/api/notebook-results')
      if (!res.ok) throw new Error(`Backend returned ${res.status}`)
      const data = await res.json()
      if (data.success) {
        setNotebookData(data)
      } else {
        throw new Error('Failed to load notebook results')
      }
    } catch (err) {
      console.warn('Could not fetch notebook results:', err.message)
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const images = notebookData ? [
    notebookData.images.original,
    notebookData.images.mask,
    notebookData.images.corrupted,
    notebookData.images.reconstructed,
  ] : []

  const psnr = notebookData?.metrics?.psnr ?? '—'
  const ssim = notebookData?.metrics?.ssim ?? '—'
  const ssimDisplay = ssim === -1 ? 'N/A' : ssim
  const lpips = notebookData?.metrics?.lpips ?? '—'
  const lpipsDisplay = lpips === -1 ? 'N/A' : lpips

  return (
    <section id="results" className="py-24 px-6 flex flex-col items-center">
      <div className="max-w-5xl w-full mx-auto">
        <div className="text-center mb-16">
          <h2 className="text-3xl sm:text-4xl font-bold text-white mb-4">
            Recovery <span className="gradient-text">Results</span>
          </h2>
         
        </div>

        {/* Scenario Info Card */}
        <div className="glass-card p-5 mb-12 border-primary-500/50 glow-primary">
          <div className="flex items-center justify-between mb-3">
            <h4 className="font-semibold text-white text-sm">
              {notebookData?.scenario || 'Central Block Loss (100×100)'}
            </h4>
            <span className="text-xs bg-red-500/20 text-red-400 px-2 py-0.5 rounded-full font-mono">
              {notebookData?.loss_pct || '~4%'} loss
            </span>
          </div>
          <p className="text-xs text-gray-400 leading-relaxed mb-3">
            {scenarioLabels[0].desc}
          </p>
          <div className="flex gap-4">
            <div>
              <span className="text-[10px] text-gray-500 uppercase">PSNR</span>
              <p className="text-success-400 font-mono font-semibold text-sm">
                {loading ? '...' : `${psnr} dB`}
              </p>
            </div>
            <div>
              <span className="text-[10px] text-gray-500 uppercase">SSIM</span>
              <p className="text-success-400 font-mono font-semibold text-sm">
                {loading ? '...' : ssimDisplay}
              </p>
            </div>
            <div>
              <span className="text-[10px] text-gray-500 uppercase">LPIPS</span>
              <p className="text-success-400 font-mono font-semibold text-sm">
                {loading ? '...' : lpipsDisplay}
              </p>
            </div>
            <div>
              <span className="text-[10px] text-gray-500 uppercase">Source</span>
              <p className="text-accent-400 font-mono font-semibold text-sm">
                {notebookData?.source || 'Colab GPU'}
              </p>
            </div>
          </div>
        </div>

        {/* 4-Panel Comparison */}
        {loading ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[0, 1, 2, 3].map(i => (
              <div key={i} className="glass-card p-3">
                <div className="aspect-square rounded-lg mb-3 skeleton" />
                <p className="text-xs text-center font-medium text-gray-500">{stepLabels[i]}</p>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="glass-card p-12 text-center">
            <p className="text-red-400 mb-2">Could not load notebook results</p>
            <p className="text-xs text-gray-500 mb-4">{error}</p>
            <p className="text-xs text-gray-500">
              Make sure the backend is running: <code className="text-primary-400">python main.py</code>
            </p>
            <button
              onClick={fetchNotebookResults}
              className="mt-4 btn-secondary text-sm"
            >
              Retry
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {images.map((img, i) => (
                <div key={i} className="glass-card p-3 transition-all duration-300 hover:scale-[1.02]">
                  {img ? (
                    <img src={img} alt={stepLabels[i]} className="w-full rounded-lg mb-3 aspect-square object-cover" />
                  ) : (
                    <div className="aspect-square rounded-lg mb-3 skeleton" />
                  )}
                  <p className="text-xs text-center font-medium text-gray-300">{stepLabels[i]}</p>
                </div>
              ))}
            </div>

            {/* Full notebook figure */}
            {notebookData?.images?.full_figure && (
              <div className="mt-8 glass-card p-6">
                <h4 className="text-sm font-semibold text-white mb-4">Original Notebook Output (matplotlib)</h4>
                <img
                  src={notebookData.images.full_figure}
                  alt="Full notebook matplotlib figure"
                  className="w-full rounded-lg"
                />
                
              </div>
            )}

            <div className="mt-8 glass-card p-6 text-center">
              <p className="text-sm text-gray-400">
                <span className="text-success-400 font-semibold">Real Results:</span>{' '}
                These images are extracted directly from the Colab notebook output.
                The MAT model achieved{' '}
                <span className="text-success-400 font-semibold">PSNR: {psnr} dB</span>
                {ssimDisplay !== 'N/A' && (
                  <>, <span className="text-success-400 font-semibold">SSIM: {ssimDisplay}</span></>
                )}
                {lpipsDisplay !== 'N/A' && (
                  <>, <span className="text-success-400 font-semibold">LPIPS: {lpipsDisplay}</span></>
                )}
                {' '}— demonstrating high-quality reconstruction from packet loss.
              </p>
            </div>
          </>
        )}
      </div>
    </section>
  )
}
