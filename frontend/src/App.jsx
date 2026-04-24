import { useState } from 'react'
import Navbar from './components/Navbar'
import Hero from './components/Hero'
import Pipeline from './components/Pipeline'
import DemoSection from './components/DemoSection'



function App() {
  return (
    <div className="min-h-screen bg-dark-950 bg-grid">
      <Navbar />
      <main>
        <Hero />
        <div className="section-divider" />
        <Pipeline />
        <div className="section-divider" />
        <DemoSection />
        <div className="section-divider" />
        {/* <ResultsShowcase /> */}
      </main>
    </div>
  )
}

export default App
