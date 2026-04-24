import { HiOutlinePhotograph, HiOutlineViewGrid, HiOutlineStatusOffline, HiOutlineSparkles } from 'react-icons/hi'

const steps = [
  {
    icon: <HiOutlinePhotograph />,
    title: 'Original Image',
    desc: 'High-quality 512×512 image ready for transmission via UDP protocol.',
    color: 'from-blue-500 to-indigo-500',
  },
  {
    icon: <HiOutlineStatusOffline />,
    title: 'Packet Loss (Mask)',
    desc: 'Network congestion causes burst loss — contiguous blocks of data are dropped entirely.',
    color: 'from-red-500 to-orange-500',
  },
  {
    icon: <HiOutlineViewGrid />,
    title: 'Corrupted Image',
    desc: 'The receiver gets an image with "visual holes" where dropped packets should be.',
    color: 'from-yellow-500 to-amber-500',
  },
  {
    icon: <HiOutlineSparkles />,
    title: 'MAT Reconstructed',
    desc: 'The Mask-Aware Transformer fills in the missing data using global attention — no retransmission needed.',
    color: 'from-emerald-500 to-cyan-500',
  },
]

export default function Pipeline() {
  return (
    <section id="pipeline" className="py-24 px-6 flex flex-col items-center">
      <div className="max-w-5xl w-full mx-auto">
        <div className="text-center mb-11">
          <h2 className="text-3xl sm:text-4xl font-bold text-white mb-4">
            How It <span className="gradient-text">Works</span>
          </h2>
          <p className="text-gray-400 h-5 max-w-4xl mx-auto">
            {/* Our 4-step pipeline demonstrates the complete journey from image transmission failure to AI-powered recovery. */}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 justify-items-center">
          {steps.map((step, i) => (
            <div key={i} className="glass-card glass-card-hover p-6 relative group transition-all duration-300">
              {/* Step Number */}
              <div className="absolute -top-3 -right-3 w-8 h-8 rounded-full bg-gradient-to-br from-primary-500 to-accent-500 flex items-center justify-center text-xs font-bold text-white shadow-lg">
                {i + 1}
              </div>

              {/* Icon */}
              <div className={`w-14 h-14 rounded-xl bg-gradient-to-br ${step.color} flex items-center justify-center text-white text-2xl mb-4 group-hover:scale-110 transition-transform duration-300`}>
                {step.icon}
              </div>

              <h3 className="text-lg font-semibold text-white mb-2">{step.title}</h3>
              <p className="text-sm text-gray-400 leading-relaxed">{step.desc}</p>

              {/* Arrow for non-last items */}
              {i < 3 && (
                <div className="hidden lg:block absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 z-10">
                  <div className="w-6 h-6 rounded-full bg-dark-800 border border-dark-600 flex items-center justify-center text-gray-500 text-xs">
                    →
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
