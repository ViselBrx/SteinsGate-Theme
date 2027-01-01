import * as vscode from 'vscode';
import { currentLanguageTag, t } from './i18n';
import { WorldLineManager } from './worldLineManager';
import { isWorldLineId, readWorldLine, WorldLineId } from './worldLines';

const ids: WorldLineId[] = ['alpha', 'beta', 'steinsGate'];
const tones: Record<WorldLineId, string> = { alpha: '#ff4d57', beta: '#ffab3d', steinsGate: '#69e6d2' };
const sigils: Record<WorldLineId, string> = {
  alpha: '<path d="M8 18a12 12 0 0 1 21-7M32 22a12 12 0 0 1-21 7M5 20h8l4-6 5 12 4-6h9"/><circle cx="20" cy="20" r="2"/>',
  beta: '<path d="M9 7v8c0 4 3 7 7 7h8M31 7v6c0 5-4 9-9 9h-6M24 22h2c5 0 8 3 8 8"/><circle cx="9" cy="7" r="2"/><circle cx="31" cy="7" r="2"/><circle cx="34" cy="30" r="2"/>',
  steinsGate: '<ellipse cx="20" cy="20" rx="8" ry="15" transform="rotate(45 20 20)"/><ellipse cx="20" cy="20" rx="8" ry="15" transform="rotate(-45 20 20)"/><circle cx="20" cy="20" r="3"/><path d="M5 35h30"/>'
};

export class WorldLineView implements vscode.WebviewViewProvider, vscode.Disposable {
  private view?: vscode.WebviewView;
  private shownId?: WorldLineId;
  private readonly changeSubscription: vscode.Disposable;

  constructor(private readonly manager: WorldLineManager, private readonly extensionUri: vscode.Uri) {
    this.changeSubscription = manager.onDidChange(() => this.refresh());
  }

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    this.shownId = undefined;
    view.webview.options = { enableScripts: true, localResourceRoots: [vscode.Uri.joinPath(this.extensionUri, 'Assets', 'fonts')] };
    view.webview.onDidReceiveMessage(message => {
      if (message?.command === 'change') void vscode.commands.executeCommand('steinsGate.changeWorldLine');
      if (message?.command === 'randomize') void vscode.commands.executeCommand('steinsGate.randomizeWorldLine');
      if (message?.command === 'meter') void vscode.commands.executeCommand('steinsGate.showDivergenceMeter');
      if (message?.command === 'jump' && isWorldLineId(message.id) && message.id !== this.manager.currentWorldLineId) {
        void this.manager.set(message.id, 'manual');
      }
    });
    this.refresh();
  }

  refresh(): void {
    if (this.view) this.view.webview.html = this.render(this.view.webview);
  }

  private render(webview: vscode.Webview): string {
    const font = (file: string) => webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, 'Assets', 'fonts', file));
    const now = readWorldLine(this.manager.currentWorldLineId);
    const previous = this.shownId ? readWorldLine(this.shownId) : undefined;
    const shifted = !!previous && previous.id !== now.id;
    this.shownId = now.id;

    const cards = ids.map(id => {
      const line = readWorldLine(id);
      const active = id === now.id;
      return `<details class="card ${id}${active ? ' active' : ''}"${active ? ' open' : ''}>
<summary><svg viewBox="0 0 40 40" aria-hidden="true">${sigils[id]}</svg>
<span><b>${escapeHtml(line.name)}</b><em>${line.divergence.toFixed(6)}%</em></span></summary>
<div class="detail">${active ? `<span class="stamp">${escapeHtml(t('Current'))}</span>` : ''}
<p>${escapeHtml(line.description)}</p><small>${escapeHtml(line.atmosphere)}<br>${escapeHtml(line.identity)}</small>
${active ? '' : `<button class="jump" data-command="jump" data-id="${id}">${escapeHtml(t('Jump to this line'))}</button>`}</div></details>`;
    }).join('');

    const sources = { startup: t('startup'), manual: t('manual'), random: t('random') };
    const log = this.manager.history.slice(-6).reverse().map(entry => {
      const time = new Date(entry.changedAt).toLocaleTimeString(currentLanguageTag(), { hour: '2-digit', minute: '2-digit' });
      return `<li class="${entry.worldLine.id}"><time>${time}</time><b>${escapeHtml(entry.worldLine.name)}</b><span>${escapeHtml(sources[entry.source])}</span></li>`;
    }).join('') || `<li>${escapeHtml(t('No records yet'))}</li>`;

    const nonce = `${Date.now()}${Math.random().toString(36).slice(2)}`;
    return `<!DOCTYPE html>
<html lang="${escapeHtml(currentLanguageTag())}"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; font-src ${webview.cspSource}; script-src 'nonce-${nonce}';">
<style>
@font-face{font-family:SGGaramond;src:url('${font('Garamond_[Fontsmagazine.com].ttf')}')}
@font-face{font-family:SGGaramond;src:url('${font('Garamond Bold Italic.ttf')}');font-style:italic;font-weight:700}
*{box-sizing:border-box}
body{margin:0;padding:10px 9px 20px;background:radial-gradient(ellipse at top,#1d1510,#08070a 70%) fixed;color:#eae0c9;font:11px/1.45 var(--vscode-editor-font-family,monospace)}
body::after{content:'';position:fixed;inset:0;pointer-events:none;background:repeating-linear-gradient(transparent 0 2px,#0005 3px),radial-gradient(transparent 60%,#000a);z-index:9}
.alpha{--c:${tones.alpha}}.beta{--c:${tones.beta}}.steinsGate{--c:${tones.steinsGate}}
header{display:flex;justify-content:space-between;align-items:end;border-bottom:3px double #6d5b3b;margin-bottom:10px}
h1{margin:0;font:italic 700 22px SGGaramond,Georgia,serif}
#clock{color:#9b8c6c;font-size:10px;padding-bottom:5px}
.scope{position:relative;border:1px solid #7a6440;border-radius:18px;overflow:hidden;background:#050605;box-shadow:inset 0 0 30px #000,0 0 0 4px #1b1611,0 0 24px -8px var(--c)}
canvas{display:block;width:100%;height:170px}
.readout{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;align-items:center;pointer-events:none}
#value{font-size:clamp(20px,11vw,40px);font-weight:700;letter-spacing:.04em;color:#fff4e0;text-shadow:0 0 4px var(--c),0 0 14px var(--c),0 0 30px var(--c);font-variant-numeric:tabular-nums}
.tag{letter-spacing:.28em;font-size:9px;color:var(--c);background:#050605cc;padding:0 4px 0 7px}
.boot{height:18px;margin:8px 2px;color:var(--c);white-space:nowrap;overflow:hidden}
.boot::after{content:'▌';animation:blink 1s steps(1) infinite}
.card{margin-top:8px;background:linear-gradient(100deg,#1b1612,#100e0c);border:1px solid #3d3427;clip-path:polygon(0 0,calc(100% - 14px) 0,100% 14px,100% 100%,0 100%);transition:transform .2s}
.card:hover{transform:translateX(3px)}
.card.active{border-color:var(--c);box-shadow:inset 4px 0 var(--c),inset 0 0 22px -12px var(--c)}
summary{display:flex;gap:9px;align-items:center;padding:7px 9px;cursor:pointer;list-style:none}
summary::-webkit-details-marker{display:none}
summary svg{width:28px;height:28px;flex:none;fill:none;stroke:var(--c);stroke-width:2;stroke-linecap:round}
.active summary svg{filter:drop-shadow(0 0 4px var(--c))}
summary span{display:flex;flex:1;justify-content:space-between;flex-wrap:wrap;align-items:baseline;gap:4px}
summary b{font:700 15px SGGaramond,Georgia,serif;letter-spacing:.06em}
summary em{font-style:normal;color:var(--c)}
.detail{padding:4px 12px 12px;border-top:1px dashed #4a4030}
.detail p{margin:5px 0}small{display:block;color:#a5967a;font-size:10px}
.stamp{float:right;margin:5px 0 4px 8px;padding:1px 5px;border:2px double var(--c);color:var(--c);text-transform:uppercase;font-size:9px;transform:rotate(-8deg)}
h2{margin:14px 0 5px;font:700 10px var(--vscode-editor-font-family,monospace);letter-spacing:.22em;color:#9b8c6c;text-transform:uppercase}
ul{margin:0;padding:6px 9px;list-style:none;border:1px solid #3d3427;background:#0a0908}
li{display:flex;gap:8px;color:#a5967a}li b{color:var(--c,#eae0c9)}li span{margin-left:auto}
.actions{display:grid;gap:6px;margin-top:14px}
button{padding:8px 10px;text-align:left;cursor:pointer;font:inherit;color:#eae0c9;background:#15110d;border:1px solid #7a6440}
button::before{content:'▸ ';color:#ffab3d}
button:hover,button:focus-visible{background:var(--c,#ffab3d);color:#140f08;outline:1px solid #fff4e0}
button:hover::before{color:#140f08}
.jump{width:100%;margin-top:8px;border-color:var(--c)}
.shift .scope,.shift #value{animation:glitch .9s steps(2) 1}
@keyframes blink{50%{opacity:0}}
@keyframes glitch{0%{transform:translateX(-7px);filter:hue-rotate(90deg)}20%{transform:translateX(6px) skewX(8deg)}40%{transform:translateX(-4px);filter:invert(1)}60%{transform:translateX(3px) skewX(-5deg)}100%{transform:none;filter:none}}
@media(prefers-reduced-motion:reduce){*,*::after{animation:none!important;transition:none!important}}
</style></head>
<body class="${now.id}${shifted ? ' shift' : ''}">
<header><h1>${escapeHtml(t('Divergence'))}</h1><span id="clock"></span></header>
<div class="scope"><canvas id="field" aria-hidden="true"></canvas>
<div class="readout"><div id="value" data-from="${(previous ?? now).divergence.toFixed(6)}" data-to="${now.divergence.toFixed(6)}">${now.divergence.toFixed(6)}</div><div class="tag">${escapeHtml(now.name)}</div></div></div>
<div class="boot" id="boot" data-text="&gt; ${escapeHtml(t('World line locked: {0}', now.name))}"></div>
${cards}
<h2>${escapeHtml(t('Session log'))}</h2><ul>${log}</ul>
<div class="actions">
<button data-command="change">${escapeHtml(t('Change World Line'))}</button>
<button data-command="randomize">${escapeHtml(t('Randomize · 47.5 / 47.5 / 5'))}</button>
<button data-command="meter">${escapeHtml(t('Divergence settings'))}</button></div>
<script nonce="${nonce}">
const vscode=acquireVsCodeApi();
document.querySelectorAll('[data-command]').forEach(b=>b.addEventListener('click',()=>vscode.postMessage({command:b.dataset.command,id:b.dataset.id})));
const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
const active=${ids.indexOf(now.id)}, tones=${JSON.stringify(ids.map(id => tones[id]))};
const canvas=document.getElementById('field'), g=canvas.getContext('2d');
function draw(ms){
  const w=canvas.clientWidth,h=170,r=devicePixelRatio||1,s=still?0:ms/1000;
  if(!w){return;}
  if(canvas.width!==Math.round(w*r)){canvas.width=Math.round(w*r);canvas.height=h*r;}
  g.setTransform(r,0,0,r,0,0);g.clearRect(0,0,w,h);
  g.strokeStyle='#6f5c3a33';g.lineWidth=1;
  for(let x=(s*8)%22;x<w;x+=22){g.beginPath();g.moveTo(x,0);g.lineTo(x,h);g.stroke();}
  for(let y=8;y<h;y+=22){g.beginPath();g.moveTo(0,y);g.lineTo(w,y);g.stroke();}
  for(let band=0;band<3;band++){
    const on=band===active;
    for(let k=0;k<(on?14:6);k++){
      g.beginPath();
      for(let x=0;x<=w+5;x+=5){
        const p=x/w, spread=Math.sin(Math.min(p*1.6,1)*Math.PI/2);
        const y=h/2+(band-1)*58*spread+Math.sin(x*.035+k*1.7-s*(1+k*.09)+band)*(2+k*(on?.75:.5))*spread;
        x?g.lineTo(x,y):g.moveTo(x,y);
      }
      g.strokeStyle=tones[band];g.globalAlpha=on?.16+(k%4)*.14:.1;g.lineWidth=on&&k%5===0?2:1;g.stroke();
    }
    if(on){
      const p=(s*.22)%1, spread=Math.sin(Math.min(p*1.6,1)*Math.PI/2);
      g.globalAlpha=1;g.fillStyle='#fff4e0';g.shadowColor=tones[band];g.shadowBlur=14;
      g.beginPath();g.arc(p*w,h/2+(band-1)*58*spread,3,0,7);g.fill();g.shadowBlur=0;
    }
  }
  g.globalAlpha=1;
  if(!still){requestAnimationFrame(draw);}
}
requestAnimationFrame(draw);
if(still){addEventListener('resize',()=>requestAnimationFrame(draw));}
const value=document.getElementById('value'), to=value.dataset.to;
if(!still){
  value.textContent=value.dataset.from;
  let step=0;
  const timer=setInterval(()=>{
    step++;
    const locked=Math.floor(step/3);
    value.textContent=to.split('').map((c,i)=>c==='.'||i<locked?c:Math.floor(Math.random()*10)).join('');
    if(locked>=to.length){clearInterval(timer);value.textContent=to;}
  },55);
}
const boot=document.getElementById('boot'), text=boot.dataset.text;
let n=still?text.length:0;
(function type(){boot.textContent=text.slice(0,n);if(n++<text.length){setTimeout(type,35);}})();
const clock=document.getElementById('clock');
(function tick(){clock.textContent=new Date().toLocaleTimeString();setTimeout(tick,1000);})();
</script></body></html>`;
  }

  dispose(): void { this.changeSubscription.dispose(); }
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
}
