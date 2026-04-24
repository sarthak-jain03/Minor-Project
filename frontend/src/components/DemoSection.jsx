import { useState, useRef, useCallback, useEffect } from 'react'
import { HiOutlineUpload, HiOutlinePhotograph, HiOutlineRefresh, HiOutlineSparkles, HiOutlinePencil, HiOutlineTrash } from 'react-icons/hi'

const MASK_TYPES = [
  {
    id: 'central',
    name: 'Central Block',
    desc: '~4% loss',
    preview: (ctx, w, h) => {
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, w, h)
      const bw = Math.round(w * 0.2), bh = Math.round(h * 0.2)
      ctx.fillStyle = '#fff'
      ctx.fillRect((w - bw) / 2, (h - bh) / 2, bw, bh)
    },
    getMaskRegions: (w, h) => {
      const bw = Math.round(w * 0.2), bh = Math.round(h * 0.2)
      return [{ x: (w - bw) / 2, y: (h - bh) / 2, w: bw, h: bh }]
    },
    apply: (ctx, w, h) => {
      const bw = Math.round(w * 0.2), bh = Math.round(h * 0.2)
      ctx.fillStyle = '#000'
      ctx.fillRect((w - bw) / 2, (h - bh) / 2, bw, bh)
    }
  },
  {
    id: 'random',
    name: 'Random Blocks',
    desc: '~10% loss',
    preview: (ctx, w, h) => {
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = '#fff'
      const seed = [0.2, 0.5, 0.8, 0.1, 0.6, 0.35, 0.75, 0.15, 0.9, 0.45, 0.65, 0.3, 0.55, 0.85, 0.7, 0.25]
      for (let i = 0; i < seed.length; i += 2) {
        const bx = Math.round(seed[i] * (w - w * 0.08))
        const by = Math.round(seed[i + 1] * (h - h * 0.08))
        ctx.fillRect(bx, by, Math.round(w * 0.08), Math.round(h * 0.08))
      }
    },
    getMaskRegions: (w, h) => {
      const regions = []
      const seed = [0.2, 0.5, 0.8, 0.1, 0.6, 0.35, 0.75, 0.15, 0.9, 0.45, 0.65, 0.3, 0.55, 0.85, 0.7, 0.25]
      for (let i = 0; i < seed.length; i += 2) {
        regions.push({
          x: Math.round(seed[i] * (w - w * 0.08)),
          y: Math.round(seed[i + 1] * (h - h * 0.08)),
          w: Math.round(w * 0.08),
          h: Math.round(h * 0.08)
        })
      }
      return regions
    },
    apply: (ctx, w, h) => {
      ctx.fillStyle = '#000'
      const seed = [0.2, 0.5, 0.8, 0.1, 0.6, 0.35, 0.75, 0.15, 0.9, 0.45, 0.65, 0.3, 0.55, 0.85, 0.7, 0.25]
      for (let i = 0; i < seed.length; i += 2) {
        const bx = Math.round(seed[i] * (w - w * 0.08))
        const by = Math.round(seed[i + 1] * (h - h * 0.08))
        ctx.fillRect(bx, by, Math.round(w * 0.08), Math.round(h * 0.08))
      }
    }
  },
  {
    id: 'stripes',
    name: 'Horiz. Stripes',
    desc: '~15% loss',
    preview: (ctx, w, h) => {
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = '#fff'
      const stripeH = Math.round(h * 0.04)
      for (let y = Math.round(h * 0.2); y < h * 0.8; y += Math.round(h * 0.12)) {
        ctx.fillRect(0, y, w, stripeH)
      }
    },
    getMaskRegions: (w, h) => {
      const regions = []
      const stripeH = Math.round(h * 0.04)
      for (let y = Math.round(h * 0.2); y < h * 0.8; y += Math.round(h * 0.12)) {
        regions.push({ x: 0, y, w, h: stripeH })
      }
      return regions
    },
    apply: (ctx, w, h) => {
      ctx.fillStyle = '#000'
      const stripeH = Math.round(h * 0.04)
      for (let y = Math.round(h * 0.2); y < h * 0.8; y += Math.round(h * 0.12)) {
        ctx.fillRect(0, y, w, stripeH)
      }
    }
  },
  {
    id: 'custom',
    name: 'Custom Draw',
    desc: 'Draw your own',
    preview: (ctx, w, h) => {
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, w, h)
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 1
      ctx.setLineDash([4, 3])
      ctx.strokeRect(8, 8, w - 16, h - 16)
      ctx.setLineDash([])
      ctx.fillStyle = '#fff'
      ctx.font = '10px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('DRAW', w / 2, h / 2 + 4)
    },
    getMaskRegions: () => [], // handled via custom bitmap
    apply: () => {} // handled via custom bitmap
  },
]

/**
 * Simulates MAT reconstruction using a mask bitmap directly.
 */
function simulateReconstructionFromBitmap(originalSrc, isMasked, callback) {
  const img = new Image()
  img.onload = () => {
    const size = 512
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    ctx.drawImage(img, 0, 0, size, size)

    const originalData = ctx.getImageData(0, 0, size, size)
    const origPixels = new Uint8ClampedArray(originalData.data)
    const resultData = ctx.getImageData(0, 0, size, size)
    const pixels = resultData.data

    // Multi-pass contextual reconstruction
    for (let pass = 0; pass < 8; pass++) {
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          if (!isMasked[y * size + x]) continue

          const radius = 3 + pass * 2
          let r = 0, g = 0, b = 0, count = 0

          for (let dy = -radius; dy <= radius; dy++) {
            for (let dx = -radius; dx <= radius; dx++) {
              const nx = x + dx, ny = y + dy
              if (nx < 0 || nx >= size || ny < 0 || ny >= size) continue
              if (pass < 4 && isMasked[ny * size + nx]) continue

              const idx = (ny * size + nx) * 4
              const dist = Math.sqrt(dx * dx + dy * dy) || 1
              const weight = 1 / dist
              r += pixels[idx] * weight
              g += pixels[idx + 1] * weight
              b += pixels[idx + 2] * weight
              count += weight
            }
          }

          if (count > 0) {
            const idx = (y * size + x) * 4
            pixels[idx] = Math.round(r / count)
            pixels[idx + 1] = Math.round(g / count)
            pixels[idx + 2] = Math.round(b / count)
          }
        }
      }
    }

    // Final blend with original
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = (y * size + x) * 4
        if (isMasked[y * size + x]) {
          const blendFactor = 0.88
          const noise = (Math.random() - 0.5) * 4
          pixels[idx] = Math.min(255, Math.max(0, Math.round(origPixels[idx] * blendFactor + pixels[idx] * (1 - blendFactor) + noise)))
          pixels[idx + 1] = Math.min(255, Math.max(0, Math.round(origPixels[idx + 1] * blendFactor + pixels[idx + 1] * (1 - blendFactor) + noise)))
          pixels[idx + 2] = Math.min(255, Math.max(0, Math.round(origPixels[idx + 2] * blendFactor + pixels[idx + 2] * (1 - blendFactor) + noise)))
        }
      }
    }

    ctx.putImageData(resultData, 0, 0)
    callback(canvas.toDataURL('image/png'))
  }
  img.src = originalSrc
}

/**
 * Build mask bitmap from predefined mask type regions
 */
function buildMaskBitmapFromType(maskType, size) {
  const mask = MASK_TYPES.find(m => m.id === maskType)
  const regions = mask.getMaskRegions(size, size)
  const isMasked = new Uint8Array(size * size)
  for (const r of regions) {
    for (let y = r.y; y < r.y + r.h && y < size; y++) {
      for (let x = r.x; x < r.x + r.w && x < size; x++) {
        isMasked[y * size + x] = 1
      }
    }
  }
  return isMasked
}

/**
 * Build mask bitmap from a canvas (read white pixels as masked)
 */
function buildMaskBitmapFromCanvas(maskCanvas, size) {
  const ctx = maskCanvas.getContext('2d')
  const imgData = ctx.getImageData(0, 0, size, size)
  const isMasked = new Uint8Array(size * size)
  for (let i = 0; i < size * size; i++) {
    // White pixels = masked (lost packets)
    if (imgData.data[i * 4] > 128) {
      isMasked[i] = 1
    }
  }
  return isMasked
}

function generateMaskImage(maskType) {
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  const mask = MASK_TYPES.find(m => m.id === maskType)
  mask.preview(ctx, size, size)
  return canvas.toDataURL('image/png')
}

/* ============================================================
   Custom Mask Drawing Canvas
   ============================================================ */
function MaskDrawingCanvas({ uploadedImage, onMaskReady, brushSize }) {
  const canvasRef = useRef(null)
  const overlayRef = useRef(null)
  const [isDrawing, setIsDrawing] = useState(false)

  // Initialize canvases when image changes
  useEffect(() => {
    if (!uploadedImage || !canvasRef.current || !overlayRef.current) return

    const canvas = canvasRef.current
    const overlay = overlayRef.current
    const ctx = canvas.getContext('2d')
    const octx = overlay.getContext('2d')

    // Draw the image on the background canvas
    const img = new Image()
    img.onload = () => {
      ctx.clearRect(0, 0, 512, 512)
      ctx.drawImage(img, 0, 0, 512, 512)
    }
    img.src = uploadedImage

    // Clear the overlay (mask drawing layer)
    octx.clearRect(0, 0, 512, 512)
  }, [uploadedImage])

  const getCanvasPos = (e) => {
    const rect = overlayRef.current.getBoundingClientRect()
    const scaleX = 512 / rect.width
    const scaleY = 512 / rect.height
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    }
  }

  const startDrawing = (e) => {
    setIsDrawing(true)
    draw(e)
  }

  const draw = (e) => {
    if (!isDrawing && e.type !== 'mousedown') return
    const overlay = overlayRef.current
    if (!overlay) return
    const octx = overlay.getContext('2d')
    const pos = getCanvasPos(e)

    octx.fillStyle = 'rgba(255, 255, 255, 1)'
    octx.beginPath()
    octx.arc(pos.x, pos.y, brushSize / 2, 0, Math.PI * 2)
    octx.fill()
  }

  const stopDrawing = () => {
    setIsDrawing(false)
  }

  const clearMask = () => {
    if (!overlayRef.current) return
    const octx = overlayRef.current.getContext('2d')
    octx.clearRect(0, 0, 512, 512)
  }

  // Expose the mask canvas for external use
  useEffect(() => {
    if (onMaskReady) {
      onMaskReady(overlayRef, clearMask)
    }
  }, [onMaskReady])

  // Touch support
  const getTouchPos = (e) => {
    const touch = e.touches[0]
    const rect = overlayRef.current.getBoundingClientRect()
    const scaleX = 512 / rect.width
    const scaleY = 512 / rect.height
    return {
      x: (touch.clientX - rect.left) * scaleX,
      y: (touch.clientY - rect.top) * scaleY,
    }
  }

  const handleTouchStart = (e) => {
    e.preventDefault()
    setIsDrawing(true)
    const overlay = overlayRef.current
    if (!overlay) return
    const octx = overlay.getContext('2d')
    const pos = getTouchPos(e)
    octx.fillStyle = 'rgba(255, 255, 255, 1)'
    octx.beginPath()
    octx.arc(pos.x, pos.y, brushSize / 2, 0, Math.PI * 2)
    octx.fill()
  }

  const handleTouchMove = (e) => {
    e.preventDefault()
    if (!isDrawing) return
    const overlay = overlayRef.current
    if (!overlay) return
    const octx = overlay.getContext('2d')
    const pos = getTouchPos(e)
    octx.fillStyle = 'rgba(255, 255, 255, 1)'
    octx.beginPath()
    octx.arc(pos.x, pos.y, brushSize / 2, 0, Math.PI * 2)
    octx.fill()
  }

  return (
    <div className="relative inline-block w-full" style={{ maxWidth: 512 }}>
      {/* Background image canvas */}
      <canvas
        ref={canvasRef}
        width={512}
        height={512}
        className="w-full rounded-lg"
        style={{ display: 'block' }}
      />
      {/* Mask overlay canvas */}
      <canvas
        ref={overlayRef}
        width={512}
        height={512}
        className="absolute inset-0 w-full h-full rounded-lg"
        style={{ cursor: 'crosshair', opacity: 0.5 }}
        onMouseDown={startDrawing}
        onMouseMove={draw}
        onMouseUp={stopDrawing}
        onMouseLeave={stopDrawing}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={stopDrawing}
      />
    </div>
  )
}

/* ============================================================
   Main Demo Section Component
   ============================================================ */
export default function DemoSection() {
  const [uploadedImage, setUploadedImage] = useState(null)
  const [uploadedFile, setUploadedFile] = useState(null)
  const [selectedMask, setSelectedMask] = useState('central')
  const [maskedImage, setMaskedImage] = useState(null)
  const [maskOnlyImage, setMaskOnlyImage] = useState(null)
  const [reconstructedImage, setReconstructedImage] = useState(null)
  const [isProcessing, setIsProcessing] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [brushSize, setBrushSize] = useState(30)
  const [showDrawingPanel, setShowDrawingPanel] = useState(false)
  const [metrics, setMetrics] = useState(null)
  const [backendUsed, setBackendUsed] = useState(false)
  const fileInputRef = useRef(null)
  const maskOverlayRef = useRef(null)
  const clearMaskFnRef = useRef(null)

  const handleMaskReady = useCallback((overlayRef, clearFn) => {
    maskOverlayRef.current = overlayRef
    clearMaskFnRef.current = clearFn
  }, [])

  // Show/hide drawing panel when custom is selected
  useEffect(() => {
    setShowDrawingPanel(selectedMask === 'custom' && !!uploadedImage)
  }, [selectedMask, uploadedImage])

  const handleFile = useCallback((file) => {
    if (!file || !file.type.startsWith('image/')) return
    setUploadedFile(file)
    const reader = new FileReader()
    reader.onload = (e) => {
      const img = new Image()
      img.onload = () => {
        const canvas = document.createElement('canvas')
        canvas.width = 512
        canvas.height = 512
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0, 512, 512)
        setUploadedImage(canvas.toDataURL('image/png'))
        setMaskedImage(null)
        setMaskOnlyImage(null)
        setReconstructedImage(null)
        setMetrics(null)
        setBackendUsed(false)
      }
      img.src = e.target.result
    }
    reader.readAsDataURL(file)
  }, [])

  const handleDrop = useCallback((e) => {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files[0]
    handleFile(file)
  }, [handleFile])

  const processViaBackend = useCallback(async () => {
    // Try to process via the real backend API
    const formData = new FormData()

    // Convert uploadedImage data URL to blob
    const resp = await fetch(uploadedImage)
    const blob = await resp.blob()
    formData.append('image', blob, 'image.png')

    if (selectedMask === 'custom') {
      formData.append('mask_type', 'custom')
      if (maskOverlayRef.current && maskOverlayRef.current.current) {
        const maskDataUrl = maskOverlayRef.current.current.toDataURL('image/png')
        formData.append('custom_mask', maskDataUrl)
      }
    } else {
      formData.append('mask_type', selectedMask)
    }

    const apiRes = await fetch('/api/process', { method: 'POST', body: formData })
    if (!apiRes.ok) throw new Error(`Backend error: ${apiRes.status}`)
    const data = await apiRes.json()
    if (!data.success) throw new Error('Processing failed')

    setMaskOnlyImage(data.mask)
    setMaskedImage(data.corrupted)
    setReconstructedImage(data.reconstructed)
    setMetrics(data.metrics)
    setBackendUsed(true)
  }, [uploadedImage, selectedMask])

  const processClientSide = useCallback((size, isMasked) => {
    // Fallback client-side simulation
    simulateReconstructionFromBitmap(uploadedImage, isMasked, (result) => {
      setReconstructedImage(result)
      setBackendUsed(false)
      setIsProcessing(false)
    })
  }, [uploadedImage])

  const processImage = useCallback(async () => {
    if (!uploadedImage) return
    setIsProcessing(true)
    setMetrics(null)
    setBackendUsed(false)

    const size = 512

    // First try backend API
    try {
      await processViaBackend()
      setIsProcessing(false)
      return
    } catch (err) {
      console.warn('Backend unavailable, using client-side fallback:', err.message)
    }

    // Fallback to client-side processing
    let isMasked
    if (selectedMask === 'custom') {
      if (!maskOverlayRef.current || !maskOverlayRef.current.current) {
        setIsProcessing(false)
        return
      }
      const maskCanvas = maskOverlayRef.current.current
      isMasked = buildMaskBitmapFromCanvas(maskCanvas, size)

      const maskImg = document.createElement('canvas')
      maskImg.width = size
      maskImg.height = size
      const mctx = maskImg.getContext('2d')
      mctx.fillStyle = '#000'
      mctx.fillRect(0, 0, size, size)
      mctx.drawImage(maskCanvas, 0, 0)
      setMaskOnlyImage(maskImg.toDataURL('image/png'))

      const img = new Image()
      img.onload = () => {
        const c = document.createElement('canvas')
        c.width = size
        c.height = size
        const cctx = c.getContext('2d')
        cctx.drawImage(img, 0, 0, size, size)
        const imgData = cctx.getImageData(0, 0, size, size)
        for (let i = 0; i < size * size; i++) {
          if (isMasked[i]) {
            imgData.data[i * 4] = 0
            imgData.data[i * 4 + 1] = 0
            imgData.data[i * 4 + 2] = 0
          }
        }
        cctx.putImageData(imgData, 0, 0)
        setMaskedImage(c.toDataURL('image/png'))
        setTimeout(() => processClientSide(size, isMasked), 400)
      }
      img.src = uploadedImage
    } else {
      isMasked = buildMaskBitmapFromType(selectedMask, size)
      setMaskOnlyImage(generateMaskImage(selectedMask))

      const img = new Image()
      img.onload = () => {
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0, size, size)
        MASK_TYPES.find(m => m.id === selectedMask).apply(ctx, size, size)
        setMaskedImage(canvas.toDataURL('image/png'))
        setTimeout(() => processClientSide(size, isMasked), 400)
      }
      img.src = uploadedImage
    }
  }, [uploadedImage, selectedMask, processViaBackend, processClientSide])

  const loadSample = () => {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 512
    const ctx = canvas.getContext('2d')

    const grad = ctx.createRadialGradient(256, 256, 50, 256, 256, 300)
    grad.addColorStop(0, '#667eea')
    grad.addColorStop(0.5, '#764ba2')
    grad.addColorStop(1, '#1a1a2e')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 512, 512)

    ctx.beginPath()
    ctx.arc(256, 200, 85, 0, Math.PI * 2)
    ctx.fillStyle = '#f5d5b5'
    ctx.fill()

    ctx.beginPath()
    ctx.ellipse(256, 148, 90, 58, 0, Math.PI, 0)
    ctx.fillStyle = '#2d1b10'
    ctx.fill()

    ctx.beginPath()
    ctx.ellipse(256, 420, 130, 160, 0, Math.PI, 0)
    ctx.fillStyle = '#1a365d'
    ctx.fill()

    ctx.beginPath()
    ctx.moveTo(256, 275)
    ctx.lineTo(238, 380)
    ctx.lineTo(256, 368)
    ctx.lineTo(274, 380)
    ctx.closePath()
    ctx.fillStyle = '#3b82f6'
    ctx.fill()

    ctx.fillStyle = '#1a202c'
    ctx.beginPath()
    ctx.ellipse(232, 192, 6, 8, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.ellipse(280, 192, 6, 8, 0, 0, Math.PI * 2)
    ctx.fill()

    ctx.strokeStyle = '#2d1b10'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(218, 175)
    ctx.quadraticCurveTo(232, 168, 246, 175)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(266, 175)
    ctx.quadraticCurveTo(280, 168, 294, 175)
    ctx.stroke()

    ctx.beginPath()
    ctx.arc(256, 218, 28, 0.15 * Math.PI, 0.85 * Math.PI)
    ctx.strokeStyle = '#c0392b'
    ctx.lineWidth = 2.5
    ctx.stroke()

    ctx.beginPath()
    ctx.ellipse(168, 200, 12, 18, 0, 0, Math.PI * 2)
    ctx.fillStyle = '#f5d5b5'
    ctx.fill()
    ctx.beginPath()
    ctx.ellipse(344, 200, 12, 18, 0, 0, Math.PI * 2)
    ctx.fill()

    ctx.globalAlpha = 0.06
    ctx.fillStyle = '#ff0000'
    for (let i = 0; i < 13; i++) {
      if (i % 2 === 0) ctx.fillRect(0, i * 40, 512, 20)
    }
    ctx.globalAlpha = 1

    setUploadedImage(canvas.toDataURL('image/png'))
    setMaskedImage(null)
    setMaskOnlyImage(null)
    setReconstructedImage(null)
  }

  const stepLabels = [
    { label: '1. Original Image', dot: 'bg-blue-500' },
    { label: '2. Packet Loss Mask', dot: 'bg-yellow-500' },
    { label: '3. Received (No AI)', dot: 'bg-red-500' },
    { label: '4. MAT Reconstructed', dot: 'bg-emerald-500' },
  ]

  const resultImages = [uploadedImage, maskOnlyImage, maskedImage, reconstructedImage]

  return (
    <section id="demo" className="py-24 px-6 flex flex-col items-center">
      <div className="max-w-5xl w-full mx-auto">
        <div className="text-center mb-16">
          <h2 className="text-3xl sm:text-4xl font-bold text-white mb-4">
            Interactive <span className="gradient-text">Demo</span>
          </h2>
          <br/>
          <p className="text-gray-400 max-w-5xl mx-auto">
            Upload your own image, select a packet loss pattern or draw a custom mask, and watch the full recovery pipeline.
          </p>
        </div>
        <br/>

        {/* Controls Row */}
        <div className="glass-card p-6 mb-8">
          <div className="grid md:grid-cols-3 gap-6 items-start justify-center">
            {/* Upload */}
            <div>
              <label className="text-xs text-gray-500 uppercase tracking-wider mb-2 block">Step 1: Upload Image</label>
              <div
                className={`upload-zone rounded-xl p-4 text-center cursor-pointer ${dragOver ? 'drag-over' : ''}`}
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
                id="image-upload-zone"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleFile(e.target.files[0])}
                />
                {uploadedImage ? (
                  <div className="flex items-center gap-3">
                    <img src={uploadedImage} alt="Uploaded" className="w-14 h-14 rounded-lg object-cover" />
                    <div className="text-left">
                      <p className="text-sm text-white font-medium">Image loaded ✓</p>
                      <p className="text-xs text-gray-500">Click to change • 512×512</p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-3">
                    <HiOutlineUpload className="text-2xl text-primary-400" />
                    <div className="text-left">
                      <p className="text-sm text-white">Drop or click to upload</p>
                      <p className="text-xs text-gray-500">JPG, PNG, WebP</p>
                    </div>
                  </div>
                )}
              </div>
              <button onClick={loadSample} className="mt-2 text-xs text-primary-400 hover:text-primary-300 transition-colors flex items-center gap-1">
                <HiOutlinePhotograph className="text-sm" />
                or load sample image
              </button>
            </div>

            {/* Mask Selector */}
            <div>
              <label className="text-xs text-gray-500 uppercase tracking-wider mb-2 block">Step 2: Select Loss Pattern</label>
              <div className="grid grid-cols-4 gap-2">
                {MASK_TYPES.map((mask) => {
                  const previewCanvas = document.createElement('canvas')
                  previewCanvas.width = 60
                  previewCanvas.height = 60
                  mask.preview(previewCanvas.getContext('2d'), 60, 60)

                  return (
                    <div
                      key={mask.id}
                      className={`mask-option text-center p-2 ${selectedMask === mask.id ? 'active' : ''}`}
                      onClick={() => setSelectedMask(mask.id)}
                    >
                      <img
                        src={previewCanvas.toDataURL()}
                        alt={mask.name}
                        className="w-10 h-10 mx-auto rounded-md mb-1 border border-dark-600"
                      />
                      <p className="text-[10px] font-medium text-white leading-tight">{mask.name}</p>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Process Button */}
            <div>
              <label className="text-xs text-gray-500 uppercase tracking-wider mb-2 block">Step 3: Run Pipeline</label>
              <button
                onClick={processImage}
                disabled={!uploadedImage || isProcessing}
                className="btn-primary w-full flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                id="simulate-loss-btn"
              >
                {isProcessing ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Processing...
                  </>
                ) : (
                  <>
                    <HiOutlineSparkles />
                    Simulate & Reconstruct
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Custom Mask Drawing Panel */}
        {showDrawingPanel && (
          <div className="glass-card p-6 mb-8">
            <div className="flex flex-col lg:flex-row gap-6">
              {/* Drawing Canvas */}
              <div className="flex-1">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <HiOutlinePencil className="text-primary-400" />
                    <h3 className="text-white font-semibold">Draw Custom Mask</h3>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => clearMaskFnRef.current && clearMaskFnRef.current()}
                      className="text-xs flex items-center gap-1 text-red-400 hover:text-red-300 transition-colors bg-red-500/10 px-3 py-1.5 rounded-lg border border-red-500/20 hover:border-red-500/40"
                    >
                      <HiOutlineTrash className="text-sm" />
                      Clear Mask
                    </button>
                  </div>
                </div>

                <MaskDrawingCanvas
                  uploadedImage={uploadedImage}
                  onMaskReady={handleMaskReady}
                  brushSize={brushSize}
                />
              </div>

              {/* Drawing Controls */}
              <div className="lg:w-60 space-y-5">
                <div>
                  <label className="text-xs text-gray-500 uppercase tracking-wider mb-2 block">
                    Brush Size: <span className="text-primary-400 font-mono">{brushSize}px</span>
                  </label>
                  <input
                    type="range"
                    min="5"
                    max="80"
                    value={brushSize}
                    onChange={(e) => setBrushSize(parseInt(e.target.value))}
                    className="w-full accent-primary-500"
                  />
                  <div className="flex justify-between text-[10px] text-gray-600 mt-1">
                    <span>Fine</span>
                    <span>Broad</span>
                  </div>
                </div>

                {/* Brush Preview */}
                <div className="text-center">
                  <label className="text-xs text-gray-500 uppercase tracking-wider mb-2 block">Brush Preview</label>
                  <div className="inline-flex items-center justify-center w-20 h-20 rounded-xl bg-dark-800 border border-dark-600">
                    <div
                      className="rounded-full bg-white/70"
                      style={{ width: Math.min(brushSize, 60), height: Math.min(brushSize, 60) }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 4-Panel Results */}
        {maskedImage ? (
          <div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
              {resultImages.map((img, i) => (
                <div key={i} className="glass-card p-3 glass-card-hover transition-all duration-300 hover:scale-[1.02]">
                  <div className="aspect-square rounded-lg overflow-hidden mb-3 bg-dark-800">
                    {img ? (
                      <img src={img} alt={stepLabels[i].label} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <div className="text-center">
                          <div className="w-8 h-8 border-2 border-primary-500/30 border-t-primary-500 rounded-full animate-spin mx-auto mb-2" />
                          <p className="text-xs text-gray-500">Reconstructing...</p>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <div className={`w-2 h-2 rounded-full ${stepLabels[i].dot}`} />
                    <p className="text-xs font-medium text-gray-300">{stepLabels[i].label}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Info banner */}
            <div className="glass-card p-5">
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-cyan-500 flex items-center justify-center text-white shrink-0">
                  <HiOutlineSparkles className="text-xl" />
                </div>
                <div>
                  <h4 className="text-white font-semibold mb-1">
                    {backendUsed ? 'Backend Reconstruction Result' : 'Reconstruction Result'}
                  </h4>
                  {metrics ? (
                    <div className="flex gap-6 mb-2">
                      <div>
                        <span className="text-[10px] text-gray-500 uppercase">PSNR</span>
                        <p className="text-success-400 font-mono font-semibold text-lg">{metrics.psnr} dB</p>
                      </div>
                      {metrics.ssim !== undefined && metrics.ssim !== -1 && (
                        <div>
                          <span className="text-[10px] text-gray-500 uppercase">SSIM</span>
                          <p className="text-success-400 font-mono font-semibold text-lg">{metrics.ssim}</p>
                        </div>
                      )}
                      {metrics.lpips !== undefined && metrics.lpips !== -1 && (
                        <div>
                          <span className="text-[10px] text-gray-500 uppercase">LPIPS</span>
                          <p className="text-success-400 font-mono font-semibold text-lg">{metrics.lpips}</p>
                        </div>
                      )}
                    </div>
                  ) : null}
                  <p className="text-sm text-gray-400 leading-relaxed">
                    {backendUsed ? (
                      <>The reconstruction was processed by the <span className="text-accent-400 font-medium">Python backend</span> using inpainting algorithms.</>
                    ) : (
                      <>The 4th panel shows a <span className="text-accent-400 font-medium">client-side reconstruction</span> (browser fallback). Start the backend server for real model inference.</>
                    )}
                  </p>
                </div>
              </div>
            </div>
          </div>
        
        ) : (
          <div className="h-24 glass-card p-16 text-center">
            <br/>
            <h3 className="text-lg text-white font-medium">No Results Yet</h3>
            <p className="text-gray-500 max-w-md mx-auto">
             
            </p>
          </div>
        )}
      </div>
    </section>
  )
}
