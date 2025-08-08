
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useWallet } from './App';

function useSFX() {
  const ctxRef = useRef(null);
  function ctx(){ if(!ctxRef.current) ctxRef.current = new (window.AudioContext||window.webkitAudioContext)(); return ctxRef.current; }
  function tone({ freq=440, duration=0.12, type='sine', gain=0.06, when=0 }) {
    const c = ctx();
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type; o.frequency.value = freq; g.gain.value = gain;
    o.connect(g); g.connect(c.destination);
    const t = c.currentTime + when;
    o.start(t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    o.stop(t + duration + 0.01);
  }
  return {
    click: () => tone({ freq: 280, type: 'square', duration: 0.07, gain: 0.05 }),
    good:  () => { tone({ freq: 520, type: 'triangle', duration: 0.1, gain: 0.06 }); tone({ freq: 740, type: 'triangle', duration: 0.12, gain: 0.06, when: .09 }); },
    cash:  () => { [660,760,880,1046].forEach((f,i)=>tone({freq:f,type:'triangle',duration:.18,gain:.07,when:i*.09})); },
    boom:  () => { tone({ freq: 120, type: 'sawtooth', duration: 0.25, gain: 0.09 }); tone({ freq: 60, type: 'sine', duration: 0.35, gain: 0.1, when:.06 }); }
  };
}

const GRID_SIZE = 25;
function genMines(num) {
  const s = new Set();
  while (s.size < num) s.add(Math.floor(Math.random() * GRID_SIZE));
  return s;
}
async function sha256Hex(str) {
  const enc = new TextEncoder();
  const buf = await crypto.subtle.digest('SHA-256', enc.encode(str));
  return [...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,'0')).join('');
}

export default function Dynamite() {
  const { wallet, selectedCurrency, updateWallet } = useWallet();
  const sfx = useSFX();

  const [theater, setTheater] = useState(false);
  const [shake, setShake] = useState(false);

  const [numMines, setNumMines] = useState(3);
  const [bet, setBet] = useState(10);
  const [started, setStarted] = useState(false);
  const [mines, setMines] = useState(new Set());
  const [revealed, setRevealed] = useState(new Set());
  const [gameOver, setGameOver] = useState(false);
  const [lost, setLost] = useState(false);
  const [multiplier, setMultiplier] = useState(1);

  const [serverSeed, setServerSeed] = useState(() => Math.random().toString(36).slice(2)+Date.now().toString(36));
  const [serverSeedHash, setServerSeedHash] = useState('');
  const [clientSeed, setClientSeed] = useState(() => Math.random().toString(36).slice(2,10));
  const [nonce, setNonce] = useState(0);
  const [fairnessOpen, setFairnessOpen] = useState(false);

  useEffect(()=>{ (async()=> setServerSeedHash(await sha256Hex(serverSeed)))(); },[serverSeed]);

  function calcMultiplier(minesCount,safe) {
    const safeTotal = GRID_SIZE - minesCount;
    if(!started) return 1;
    const base = Math.max(1.05, (GRID_SIZE/(safeTotal||1))*0.8);
    const growth = 0.22;
    return +(base + safe*growth).toFixed(2);
  }
  useEffect(()=> setMultiplier(calcMultiplier(numMines, revealed.size)), [numMines, revealed.size, started]);

  const profit = useMemo(()=> started ? Math.max(0, Math.floor(bet*multiplier)-bet) : 0, [bet, multiplier, started]);

  function startGame(){
    if (bet <= 0 || bet > wallet[selectedCurrency]) { alert('Invalid bet or insufficient balance.'); return; }
    updateWallet(-bet);
    setMines(genMines(numMines));
    setRevealed(new Set());
    setGameOver(false); setLost(false); setStarted(true); setNonce(n=>n+1);
  }

  function reveal(i){
    if(!started || gameOver || revealed.has(i)) return;
    sfx.click();
    if(mines.has(i)){
      // Flip the bomb tile too so you see the explosion immediately
      const next = new Set(revealed); next.add(i); setRevealed(next);
      setLost(true); setGameOver(true); setShake(true);
      setTimeout(()=>setShake(false), 280);
      setTimeout(()=>sfx.boom(),10);
      return;
    }
    const next = new Set(revealed); next.add(i); setRevealed(next); sfx.good();
  }

  function cashOut(){ if(!started || gameOver) return; const win = Math.floor(bet*multiplier); updateWallet(win); sfx.cash(); setGameOver(true); }
  function reset(){ setStarted(false); setGameOver(false); setLost(false); setRevealed(new Set()); setMines(new Set()); setMultiplier(1); }

  const boardWidth = theater ? '26vw' : '15vw';

  async function copy(t){ try{ await navigator.clipboard.writeText(t);}catch{} }
  function regen(){ setServerSeed(Math.random().toString(36).slice(2)+Date.now().toString(36)); setClientSeed(Math.random().toString(36).slice(2,10)); setNonce(0); }

  return (
    <div className="flex items-center justify-center min-h-[calc(100vh-80px)] p-4">
      <div className="w-full max-w-6xl">
        <div className={`glass rounded-2xl p-4 ${shake ? 'animate-shake' : ''}`}>
          <div className="flex justify-between items-center mb-3">
            <h2 className="text-xl font-semibold flex items-center gap-2">🧨 Dynamite</h2>
            <div className="flex items-center gap-2">
              <button onClick={()=>setTheater(t=>!t)} className="btn btn-ghost">{theater?'Exit Theater':'Theater Mode'}</button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="glass rounded-2xl p-4">
              <div className="text-[12px] uppercase tracking-wide text-white/60">Bet Amount</div>
              <input type="number" min="1" max={wallet[selectedCurrency]} value={bet} onChange={e=>setBet(Number(e.target.value))} className="input-clean mt-1" disabled={started && !gameOver} />

              <div className="mt-4 text-[12px] uppercase tracking-wide text-white/60">Mines (1–24)</div>
              <div className="mt-1">
                <select value={numMines} onChange={e=>setNumMines(Number(e.target.value))} className="input-clean" disabled={started && !gameOver}>
                  {Array.from({length:24},(_,i)=>i+1).map(n=> <option key={n} value={n}>{n}</option>)}
                </select>
              </div>

              {started && (
                <div className="">
                  <div className="mt-4 text-[12px] uppercase tracking-wide text-white/60">Multiplier</div>
                  <div className="statbox">{multiplier.toFixed(2)}x</div>
                  <div className="mt-4 text-[12px] uppercase tracking-wide text-white/60">Profit</div>
                  <div className="statbox">{profit} {selectedCurrency}</div>
                </div>
              )}

              <div className="flex gap-2 mt-4">
                {!started || gameOver ? (
                  <button onClick={startGame} className="btn btn-primary flex-1">{started && gameOver ? 'New Game' : 'Start Game'}</button>
                ) : (
                  <button onClick={cashOut} className="btn btn-green flex-1">Cash Out</button>
                )}
                {started && !gameOver && <button onClick={reset} className="btn btn-gray">Reset</button>}
              </div>

              {gameOver && (
                <div className={`mt-3 text-center font-semibold ${lost ? 'text-red-400' : 'text-green-400'}`}>
                  {lost ? 'Boom! You hit dynamite and lost your bet.' : `Cashed out for ${Math.floor(bet * multiplier)} ${selectedCurrency}.`}
                </div>
              )}
            </div>

            <div className="md:col-span-2 glass rounded-2xl p-6 flex items-center justify-center overflow-hidden">
              <div className="grid grid-cols-5 gap-1" style={{ width: boardWidth, maxWidth: '90vmin' }}>
                {[...Array(GRID_SIZE)].map((_, i) => {
                  const isRevealed = revealed.has(i);
                  const isMine = gameOver && mines.has(i);
                  const canClick = started && !gameOver && !isRevealed;
                  const innerStyle = { transform: isRevealed ? 'rotateY(180deg)' : 'rotateY(0deg)' };
                  return (
                    <button key={i} onClick={()=>canClick && reveal(i)} disabled={!canClick} className="aspect-square tile" aria-label={isMine ? 'Mine' : isRevealed ? 'Safe' : 'Hidden'}>
                      <div className="tile-inner" style={innerStyle}>
                        <div className="tile-face tile-front" />
                        {!isMine && <div className="tile-face tile-safe">✔️</div>}
                        {isMine && <div className="tile-face tile-bomb">💥</div>}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <div className="glass px-4 py-3 mt-2 rounded-2xl">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 text-sm">
            <div className="flex items-center gap-2"><span className="text-white/60 uppercase text-[11px]">Server (hashed)</span><span className="font-mono text-white/90">{serverSeedHash ? serverSeedHash.slice(0,20)+'…' : '…'}</span><button className="btn btn-ghost text-xs px-2 py-1" onClick={()=>copy(serverSeedHash)}>Copy</button></div>
            <div className="flex items-center gap-2"><span className="text-white/60 uppercase text-[11px]">Client</span><span className="font-mono text-white/90">{clientSeed}</span><button className="btn btn-ghost text-xs px-2 py-1" onClick={()=>copy(clientSeed)}>Copy</button></div>
            <div className="flex items-center gap-2"><span className="text-white/60 uppercase text-[11px]">Nonce</span><span className="font-mono text-white/90">{nonce}</span></div>
            <div className="flex items-center gap-2"><button className="btn btn-ghost text-xs px-2 py-1" onClick={()=>setFairnessOpen(true)}>Fairness</button><button className="btn btn-ghost text-xs px-2 py-1" onClick={()=>regen()}>Regenerate</button></div>
          </div>
        </div>

        {fairnessOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/60" onClick={()=>setFairnessOpen(false)}></div>
            <div className="glass max-w-lg w-full rounded-2xl p-5 relative">
              <div className="text-lg font-semibold mb-2">Fairness</div>
              <p className="text-sm text-white/70 mb-3">Demo-only preview of a provably fair display.</p>
              <div className="text-xs space-y-2">
                <div><span className="text-white/60">Server Seed (hashed):</span> <span className="font-mono break-all">{serverSeedHash}</span></div>
                <div><span className="text-white/60">Server Seed (secret):</span> <span className="font-mono break-all">{serverSeed}</span></div>
                <div><span className="text-white/60">Client Seed:</span> <span className="font-mono">{clientSeed}</span></div>
                <div><span className="text-white/60">Nonce:</span> <span className="font-mono">{nonce}</span></div>
              </div>
              <div className="mt-4 flex justify-end gap-2">
                <button className="btn btn-ghost" onClick={()=>regen()}>Regenerate</button>
                <button className="btn btn-primary" onClick={()=>setFairnessOpen(false)}>Close</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
