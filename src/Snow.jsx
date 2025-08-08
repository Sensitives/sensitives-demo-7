
import React, { useEffect, useRef } from 'react';

export default function Snow({running}){
  const ref = useRef(null);
  const animRef = useRef(null);
  const flakesRef = useRef([]);

  useEffect(()=>{
    const c = ref.current;
    const ctx = c.getContext('2d');
    let w = c.width = window.innerWidth;
    let h = c.height = window.innerHeight;

    function onResize(){
      w = c.width = window.innerWidth;
      h = c.height = window.innerHeight;
      // regenerate a number of flakes proportional to area
      const count = Math.min(180, Math.floor((w*h)/18000));
      flakesRef.current = Array.from({length:count}, ()=> ({
        x: Math.random()*w,
        y: Math.random()*h,
        r: 1 + Math.random()*2.2,
        s: 0.5 + Math.random()*1.2,
        a: Math.random()*Math.PI*2
      }));
    }
    onResize();
    window.addEventListener('resize', onResize);

    function draw(){
      if(!running) { animRef.current = requestAnimationFrame(draw); return; }
      ctx.clearRect(0,0,w,h);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      for(const f of flakesRef.current){
        f.a += 0.01;
        f.y += f.s;
        f.x += Math.cos(f.a)*0.4;
        if(f.y > h+5){ f.y = -5; f.x = Math.random()*w; }
        if(f.x < -5){ f.x = w+5; } else if(f.x> w+5){ f.x = -5; }
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI*2);
        ctx.fill();
      }
      animRef.current = requestAnimationFrame(draw);
    }
    animRef.current = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(animRef.current); window.removeEventListener('resize', onResize); };
  }, [running]);

  return <canvas ref={ref} style={{position:'fixed', inset:0, pointerEvents:'none'}}/>;
}
