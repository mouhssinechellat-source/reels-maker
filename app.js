const $ = id => document.getElementById(id);
const stage = $('stage'), vid = $('vid'), frame = $('frame');

// ================= منطقة الرأس (القناع) =================
// مناطق الظهور: إحداثيات بالبكسل الأصلي للصورة (العرض، الارتفاع، النقاط). المفتاح = اسم الملف بدون الامتداد.
// لتعديل منطقة قالب: غيّر النقاط. ولقالب جديد: أضف سطرًا بنفس اسم ملفه.
const P = (w, h, pts) => pts.map(([x, y]) => [x / w, y / h]);
const E = (w, h, cx, cy, rx, ry, n = 72) => Array.from({ length: n }, (_, i) => {
  const a = i / n * 2 * Math.PI; return [(cx + rx * Math.cos(a)) / w, (cy + ry * Math.sin(a)) / h];
});
const SCRIBBLE = P(736, 736, [[260,60],[370,45],[470,75],[515,140],[505,230],[470,290],[460,380],[430,440],[340,460],[280,430],[247,330],[240,290],[205,220],[200,130]]);
const AREAS = {
  img3: P(735, 720, [[300,140],[400,128],[490,165],[525,260],[500,330],[470,400],[400,440],[320,420],[275,360],[262,250],[275,180]]),
  img4: P(736, 981, [[230,200],[330,195],[430,260],[440,320],[420,380],[380,450],[320,480],[270,450],[220,400],[170,370],[185,290]]),
  img5: SCRIBBLE,
  img6: E(675, 1200, 405, 500, 165, 160),
  img7: SCRIBBLE,
  img8: P(736, 736, [[200,350],[215,270],[250,200],[310,158],[400,143],[490,160],[550,215],[575,300],[560,390],[520,450],[500,490],[330,520],[210,520],[195,490],[205,445],[185,430],[195,410],[165,380]]),
  oval: E(1080, 1920, 540, 960, 400, 560),
  circle: E(1080, 1920, 540, 960, 400, 400),
  round: P(1080, 1920, [[120,420],[960,420],[960,1500],[120,1500]]),
  arch: P(1080, 1920, [[160,1500],[160,780], ...Array.from({ length: 19 }, (_, i) => { const a = Math.PI + i / 18 * Math.PI; return [540 + 380 * Math.cos(a), 780 + 380 * Math.sin(a)]; }), [920,1500]])
};
const AW = 1080, AH = 1920;
const wrap = document.createElement('div');
wrap.style.cssText = 'position:absolute;inset:0';
stage.insertBefore(wrap, vid); wrap.appendChild(vid);
$('sS').min = 20; $('sS').max = 300;
$('sX').step = $('sY').step = 0.5;

// منطقة الرأس بإحداثيات المسرح (0..1) مع نفس ملاءمة contain المستخدمة للقالب
function areaPoly() {
  const key = (frame.getAttribute('src') || '').split('/').pop().replace(/\.[^.]+$/, '').replace(/_+$/, '');
  const pts = AREAS[key] || E(1, 1, .5, .5, .35, .3);
  const iw = frame.naturalWidth || AW, ih = frame.naturalHeight || AH;
  const c = Math.min(AW / iw, AH / ih), dw = iw * c, dh = ih * c;
  const ox = (AW - dw) / 2, oy = (AH - dh) / 2;
  return pts.map(([x, y]) => [(ox + x * dw) / AW, (oy + y * dh) / AH]);
}
function areaBox(poly) {
  const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}
function layout() {
  const poly = areaPoly(), b = areaBox(poly);
  wrap.style.clipPath = 'polygon(' + poly.map(([x, y]) => `${x * 100}% ${y * 100}%`).join(',') + ')';
  Object.assign(vid.style, {
    inset: 'auto', left: b.x * 100 + '%', top: b.y * 100 + '%',
    width: b.w * 100 + '%', height: b.h * 100 + '%', objectFit: 'cover',
    transform: `translate(${$('sX').value}cqw, ${$('sY').value * 16 / 9}cqw) scale(${$('sS').value / 100})`
  });
}
frame.addEventListener('load', layout);

// القوالب
const strip = $('strip');
TEMPLATES.forEach((t, i) => {
  const b = document.createElement('button');
  b.title = t.name;
  b.innerHTML = `<img src="${t.src}" alt="${t.name}">`;
  b.onclick = () => selectTemplate(i);
  strip.appendChild(b);
});
function selectTemplate(i) {
  frame.src = TEMPLATES[i].src;
  [...strip.children].forEach((b, j) => b.classList.toggle('on', i === j));
}
selectTemplate(0);

// الفيديو
$('file').onchange = e => {
  const f = e.target.files[0];
  if (!f) return;
  if (vid.src) URL.revokeObjectURL(vid.src);
  vid.src = URL.createObjectURL(f);
  vid.play().catch(() => {});
};

// النصوص والخط
$('inTop').oninput = e => $('capTop').textContent = e.target.value;
$('inBottom').oninput = e => $('capBottom').textContent = e.target.value;
$('font').onchange = e => stage.style.fontFamily = `"${e.target.value}", sans-serif`;

// أشرطة التمرير
function applyTransform() {
  layout();
  $('vY').textContent = $('sY').value;
  $('vX').textContent = $('sX').value;
  $('vS').textContent = $('sS').value;
}
['sY', 'sX', 'sS'].forEach(id => $(id).oninput = applyTransform);
applyTransform();

// ================= التصدير: Canvas + MediaRecorder + الصوت =================
const W = 1080, H = 1920;
const canvas = document.createElement('canvas');
canvas.width = W; canvas.height = H;
const ctx = canvas.getContext('2d');
let audioCtx, audioDest;

function setProgress(p, msg) {
  $('progress').hidden = false;
  $('bar').style.width = p + '%';
  $('status').textContent = msg || '';
}

function wrapLines(text, maxW) {
  const lines = []; let cur = '';
  for (const w of text.replace(/\s+/g, ' ').trim().split(' ')) {
    const t = cur ? cur + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}

function drawCaption(text, where, font) {
  if (!text.trim()) return;
  const size = W * 0.065, lh = size * 1.5;
  ctx.font = `700 ${size}px "${font}", sans-serif`;
  const lines = wrapLines(text, W * 0.88);
  const y0 = where === 'top' ? H * 0.04 : H * 0.95 - lines.length * lh;
  lines.forEach((l, i) => ctx.fillText(l, W / 2, y0 + i * lh + lh / 2));
}

function drawFrame() {
  const k = W / stage.clientWidth;               // نسبة تكبير الظل عن المعاينة
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);

  // الفيديو: داخل منطقة الرأس فقط (cover داخل صندوقها + إزاحة + تكبير، مطابق للمعاينة)
  if (vid.videoWidth) {
    const poly = areaPoly(), b = areaBox(poly);
    const bx = b.x * W, by = b.y * H, bw = b.w * W, bh = b.h * H;
    const c = Math.max(bw / vid.videoWidth, bh / vid.videoHeight);
    const dw = vid.videoWidth * c, dh = vid.videoHeight * c;
    ctx.save();
    ctx.beginPath();
    poly.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x * W, y * H));
    ctx.closePath(); ctx.clip();
    ctx.translate(bx + bw / 2 + $('sX').value / 100 * W, by + bh / 2 + $('sY').value / 100 * H);
    ctx.scale($('sS').value / 100, $('sS').value / 100);
    ctx.drawImage(vid, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();
  }

  // القالب: contain + screen (مطابق للمعاينة)
  if (frame.naturalWidth) {
    const c = Math.min(W / frame.naturalWidth, H / frame.naturalHeight);
    const dw = frame.naturalWidth * c, dh = frame.naturalHeight * c;
    ctx.globalCompositeOperation = 'screen';
    ctx.drawImage(frame, (W - dw) / 2, (H - dh) / 2, dw, dh);
    ctx.globalCompositeOperation = 'source-over';
  }

  // التعليقات
  const font = $('font').value;
  ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.shadowColor = '#000'; ctx.shadowBlur = 8 * k; ctx.shadowOffsetY = 2 * k;
  drawCaption($('inTop').value, 'top', font);
  drawCaption($('inBottom').value, 'bottom', font);
  ctx.shadowColor = 'transparent';
}

function pickMime() {
  const list = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/webm;codecs=vp9,opus',
                'video/webm;codecs=vp8,opus', 'video/webm'];
  return list.find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m));
}

function once(el, ev) { return new Promise(r => el.addEventListener(ev, r, { once: true })); }

async function exportVideo() {
  if (!vid.src) return setProgress(0, 'ارفع مقطع فيديو أولًا.');
  const mime = pickMime();
  if (!mime) return setProgress(0, 'المتصفح لا يدعم تسجيل الفيديو. جرّب Chrome أو Safari حديث.');

  const btn = $('exportBtn');
  btn.disabled = true;
  setProgress(0, 'جارٍ التجهيز... ابقَ في هذه الصفحة حتى ينتهي التصدير.');
  const wasLoop = vid.loop;

  try {
    await document.fonts.load(`700 70px "${$('font').value}"`);
    if (!vid.duration || !isFinite(vid.duration)) throw new Error('تعذّر قراءة مدة الفيديو.');

    // الصوت: نمرّر صوت الفيديو إلى MediaStream دون تشغيله بصوت عالٍ
    if (!audioCtx) {
      audioCtx = new AudioContext();
      audioDest = audioCtx.createMediaStreamDestination();
      audioCtx.createMediaElementSource(vid).connect(audioDest);
    }
    await audioCtx.resume();

    vid.pause(); vid.loop = false; vid.muted = false;
    if (vid.currentTime > 0) { vid.currentTime = 0; await once(vid, 'seeked'); }

    const stream = canvas.captureStream(30);
    audioDest.stream.getAudioTracks().forEach(t => stream.addTrack(t));
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8e6 });
    const chunks = [];
    rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    const stopped = once(rec, 'stop');

    drawFrame();
    rec.start(500);
    await vid.play();

    let running = true;
    const loop = () => {
      if (!running) return;
      drawFrame();
      setProgress(Math.min(99, vid.currentTime / vid.duration * 100), 'جارٍ التصدير...');
      requestAnimationFrame(loop);
    };
    loop();

    await once(vid, 'ended');
    running = false;
    drawFrame();
    rec.stop();
    await stopped;

    const ext = mime.startsWith('video/mp4') ? 'mp4' : 'webm';
    const url = URL.createObjectURL(new Blob(chunks, { type: mime }));
    const a = document.createElement('a');
    a.href = url; a.download = `reel-${Date.now()}.${ext}`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    setProgress(100, `تم التصدير وبدأ التحميل (${ext.toUpperCase()}).`);
  } catch (err) {
    console.error(err);
    setProgress(0, 'فشل التصدير: ' + err.message);
  } finally {
    vid.loop = wasLoop; vid.muted = true; vid.currentTime = 0;
    vid.play().catch(() => {});
    btn.disabled = false;
  }
}
$('exportBtn').onclick = exportVideo;