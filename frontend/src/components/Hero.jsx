import { useState, useEffect } from 'react'
import { HiOutlineArrowDown, HiOutlineChip, HiOutlineWifi } from 'react-icons/hi'

export default function Hero() {
  const [psnr, setPsnr] = useState(null)
  const [lpips, setLpips] = useState(null)

  useEffect(() => {
    fetch('/api/notebook-results')
      .then(r => r.ok ? r.json() : Promise.reject('Backend not available'))
      .then(data => {
        if (data.success) {
          setPsnr(data.metrics.psnr)
          setLpips(data.metrics.lpips)
        }
      })
      .catch(() => { /* Backend not running yet — fine */ })
  }, [])

  const psnrText = psnr ? `${psnr} dB PSNR` : 'high PSNR'
  const lpipsText = lpips && lpips !== -1 ? `${lpips} LPIPS` : 'low LPIPS'

  return (
    <section className="relative min-h-screen flex items-center justify-center pt-20 px-6 overflow-hidden">
      {/* Background Effects */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-primary-500/10 rounded-full blur-[120px] animate-float" />
        <div className="absolute bottom-1/4 right-1/4 w-80 h-80 bg-accent-500/10 rounded-full blur-[100px] animate-float" style={{ animationDelay: '3s' }} />
        <div className="absolute top-1/2 left-1/2 w-64 h-64 bg-pink-500/5 rounded-full blur-[80px]" />
      </div>

      <div className="max-w-5xl mx-auto text-center relative z-10">
        

        {/* Title */}
        <h1 className="text-4xl sm:text-5xl lg:text-7xl font-bold leading-tight mb-6 animate-fade-in-up" style={{ animationDelay: '0.15s' }}>
          <span className="text-white">Deep Learning</span>
          <br />
          <span className="gradient-text">Packet Loss Recovery</span>
        </h1>

        {/* Subtitle */}
        <p className="text-lg sm:text-xl text-gray-400 max-w-3xl mx-auto mb-8 leading-relaxed animate-fade-in-up" style={{ animationDelay: '0.3s' }}>
          A novel <span className="text-white font-medium">receiver-side recovery mechanism</span> utilizing the open-source{' '}
          <span className="text-accent-400 font-medium">Mask-Aware Transformer (MAT)</span> to contextually reconstruct missing image data
          
        </p>

        <br/>

        {/* CTA */}
        <div className="flex flex-wrap  justify-center gap-4 animate-fade-in-up" style={{ animationDelay: '0.6s' }}>
          <a href="#demo" className="btn-primary flex items-center gap-2">
            Try Live Demo
            <HiOutlineArrowDown className="animate-bounce" />
          </a>
          <a href="#about" className="btn-secondary">
            Learn More
          </a>
        </div>
      </div>
    </section>
  )
}
