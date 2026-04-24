export default function Architecture() {
  return (
    <section id="architecture" className="py-24 px-6">
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-16">
          <h2 className="text-3xl sm:text-4xl font-bold text-white mb-4">
            MAT <span className="gradient-text">Architecture</span>
          </h2>
          <p className="text-gray-400 max-w-2xl mx-auto">
            The Mask-Aware Transformer uses a large-scale encoder-decoder structure optimized for "Large Hole" scenarios.
          </p>
        </div>

        <div className="grid lg:grid-cols-2 gap-8">
          {/* Architecture Diagram */}
          <div className="glass-card p-8">
            <h3 className="text-lg font-semibold text-white mb-6">Encoder-Decoder Pipeline</h3>
            <div className="space-y-4">
              {/* Input */}
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-xl bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center text-white text-xs font-semibold shrink-0">
                  Input
                </div>
                <div className="flex-1 h-0.5 bg-gradient-to-r from-blue-500 to-indigo-500" />
                <span className="text-xs text-gray-500">512×512 + Mask</span>
              </div>

              {/* Encoder */}
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white text-xs font-semibold shrink-0">
                  Conv
                </div>
                <div className="flex-1 h-0.5 bg-gradient-to-r from-purple-500 to-pink-500" />
                <span className="text-xs text-gray-500">Feature Extraction</span>
              </div>

              {/* Transformer Blocks */}
              <div className="bg-dark-800/50 rounded-xl p-4 border border-primary-500/20">
                <div className="text-xs text-primary-400 font-semibold mb-3 uppercase tracking-wider">Transformer Blocks (T₁ — T₅)</div>
                <div className="flex gap-2 mb-3">
                  {[1,2,3,4,5].map(i => (
                    <div key={i} className="flex-1 h-10 rounded-lg bg-gradient-to-b from-primary-500/30 to-primary-600/30 border border-primary-500/20 flex items-center justify-center text-xs text-primary-300 font-mono">
                      T{i}
                    </div>
                  ))}
                </div>
                <div className="flex items-center gap-2 text-xs text-gray-500">
                  <div className="w-3 h-3 rounded bg-primary-500/30 border border-primary-500/20" />
                  <span>Multi-Head Contextual Attention (MCA)</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-gray-500 mt-1">
                  <div className="w-3 h-3 rounded bg-accent-500/30 border border-accent-500/20" />
                  <span>Mask Updating at each layer</span>
                </div>
              </div>

              {/* SMM */}
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-xl bg-gradient-to-br from-pink-500 to-rose-600 flex items-center justify-center text-white text-[10px] font-semibold shrink-0 text-center leading-tight">
                  SMM
                </div>
                <div className="flex-1 h-0.5 bg-gradient-to-r from-pink-500 to-orange-500" />
                <span className="text-xs text-gray-500">Style Manipulation Module</span>
              </div>

              {/* Output */}
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-xl bg-gradient-to-br from-emerald-500 to-green-600 flex items-center justify-center text-white text-xs font-semibold shrink-0">
                  Output
                </div>
                <div className="flex-1 h-0.5 bg-gradient-to-r from-green-500 to-emerald-500" />
                <span className="text-xs text-gray-500">Reconstructed 512×512</span>
              </div>
            </div>
          </div>

          {/* MCA Explanation */}
          <div className="space-y-6">
            <div className="glass-card p-6 glass-card-hover">
              <h3 className="text-lg font-semibold text-white mb-4">Multi-Head Contextual Attention (MCA)</h3>
              <p className="text-sm text-gray-400 leading-relaxed mb-4">
                The core innovation. Unlike standard Transformers that waste energy "attending" to the empty hole, MCA:
              </p>
              <ol className="space-y-3 text-sm text-gray-300">
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-primary-500/20 text-primary-400 flex items-center justify-center text-xs font-bold shrink-0">1</span>
                  Identifies which tokens are <span className="text-red-400 font-medium">"invalid"</span> (the dropped packets)
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-primary-500/20 text-primary-400 flex items-center justify-center text-xs font-bold shrink-0">2</span>
                  Shifts all mathematical "weight" to the <span className="text-success-400 font-medium">"valid"</span> tokens (safe pixels)
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-primary-500/20 text-primary-400 flex items-center justify-center text-xs font-bold shrink-0">3</span>
                  Reconstructs missing tokens based on <span className="text-accent-400 font-medium">highest-probability structural continuation</span>
                </li>
              </ol>
            </div>

            <div className="glass-card p-6 glass-card-hover">
              <h3 className="text-lg font-semibold text-white mb-4">Mathematical Foundation</h3>
              <div className="bg-dark-800/80 rounded-xl p-4 font-mono text-sm text-center">
                <p className="text-primary-300 mb-3">
                  Att(<span className="text-cyan-300">Q</span>, <span className="text-green-300">K</span>, <span className="text-yellow-300">V</span>)
                  = Softmax(<span className="text-cyan-300">Q</span><span className="text-green-300">K</span><sup>T</sup> + <span className="text-pink-300">M'</span>) / √d<sub>k</sub>) · <span className="text-yellow-300">V</span>
                </p>
                <div className="section-divider my-3" />
                <div className="text-xs text-gray-400 text-left space-y-1">
                  <p><span className="text-pink-300 font-semibold">M'ᵢⱼ</span> = 0, if token j is <span className="text-success-400">valid</span></p>
                  <p><span className="text-pink-300 font-semibold">M'ᵢⱼ</span> = −τ, if token j is <span className="text-red-400">invalid</span></p>
                </div>
              </div>
              <p className="text-xs text-gray-500 mt-3">
                The mask M' ensures the model never attends to missing data, instead using global context from valid pixels.
              </p>
            </div>

            <div className="glass-card p-6 glass-card-hover">
              <h3 className="text-sm font-semibold text-white mb-2">Why Transformers Over CNNs?</h3>
              <p className="text-xs text-gray-400 leading-relaxed">
                CNNs have a <span className="text-red-400">limited receptive field</span> — they only see nearby pixels.
                For large holes (e.g., 100×100 blocks), in the center of the hole, the CNN "loses its way" because
                it cannot "see" safe pixels far away. Transformers use <span className="text-accent-400">Global Attention</span> —
                every token can see every other token, regardless of distance.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
