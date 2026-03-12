import { useEffect, useRef, useState } from 'react'
import './App.css'

function App() {
  const [price, setPrice] = useState(null)
  const [lastPrice, setLastPrice] = useState(null)
  const [connected, setConnected] = useState(false)
  const [history, setHistory] = useState([])
  const latestPriceRef = useRef(null)

  useEffect(() => {
    const ws = new WebSocket('ws://localhost:8000/ws/btc')
    ws.onopen = () => {
      setConnected(true)
    }
    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data)
        latestPriceRef.current = data.price
      } catch (e) {
        console.error('Error parsing message', e)
      }
    }
    ws.onclose = () => {
      setConnected(false)
    }
    ws.onerror = () => {
      setConnected(false)
    }

    const sampleInterval = setInterval(() => {
      const sampled = latestPriceRef.current
      if (sampled == null) return
      setLastPrice((prev) => (price == null ? prev : price))
      setPrice(sampled)
      setHistory((prev) => {
        const next = [...prev, sampled]
        if (next.length > 60) next.shift()
        return next
      })
    }, 2000)

    const pingInterval = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send('ping')
      }
    }, 15000)

    return () => {
      clearInterval(sampleInterval)
      clearInterval(pingInterval)
      ws.close()
    }
  }, [price])

  const trend =
    price != null && lastPrice != null
      ? price > lastPrice
        ? 'up'
        : price < lastPrice
        ? 'down'
        : 'flat'
      : null

  const formattedPrice = price != null ? price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '--'
  const max = history.length ? Math.max(...history) : 0
  const min = history.length ? Math.min(...history) : 0
  const range = max - min || 1
  const yTicks =
    history.length > 1
      ? [
          { label: max.toFixed(2), pos: 0 },
          { label: ((max + min) / 2).toFixed(2), pos: 50 },
          { label: min.toFixed(2), pos: 100 },
        ]
      : []
  const points = history.map((p, i) => {
    const x = (i / Math.max(history.length - 1, 1)) * 100
    const y = 100 - ((p - min) / range) * 100
    return `${x},${y}`
  })

  return (
    <>
      <main className="app">
        <header className="header">
          <h1>Bitcoin en tiempo real</h1>
          <p>Datos en vivo vía Binance (par BTC/USDT)</p>
          <div className="header-status">
            <span className={`status ${connected ? 'ok' : 'down'}`}>
              {connected ? 'Conectado' : 'Desconectado'}
            </span>
          </div>
        </header>

        <section className="price-card">
          <div className="price-row">
            <span className="label">Precio actual</span>
            <span className={`price ${trend ?? ''}`}>{formattedPrice} USDT</span>
          </div>
          {trend && (
            <div className="trend">
              {trend === 'up' && '⬆ Subiendo'}
              {trend === 'down' && '⬇ Bajando'}
              {trend === 'flat' && '→ Sin cambios'}
            </div>
          )}
        </section>

        <section className="chart">
          <h2>Últimos ticks</h2>
          <div className="chart-inner">
            {history.length > 1 ? (
              <div className="chart-grid">
                <div className="y-axis" aria-label="Eje Y">
                  {yTicks.map((t) => (
                    <div
                      key={`${t.label}-${t.pos}`}
                      className="y-tick"
                      style={{ top: `${t.pos}%` }}
                    >
                      {t.label}
                    </div>
                  ))}
                </div>
                <div className="plot">
                  <svg viewBox="0 0 100 100" preserveAspectRatio="none">
                    <line x1="0" y1="0" x2="100" y2="0" stroke="rgba(255,255,255,0.08)" strokeWidth="0.6" />
                    <line x1="0" y1="50" x2="100" y2="50" stroke="rgba(255,255,255,0.06)" strokeWidth="0.6" />
                    <line x1="0" y1="100" x2="100" y2="100" stroke="rgba(255,255,255,0.08)" strokeWidth="0.6" />
                    <polyline
                      fill="none"
                      stroke="var(--accent)"
                      strokeWidth="1.5"
                      points={points.join(' ')}
                    />
                  </svg>
                </div>
              </div>
            ) : (
              <p className="muted">Esperando datos de Binance…</p>
            )}
          </div>
        </section>
      </main>
    </>
  )
}

export default App
