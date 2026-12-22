// No camera stream or frames leave this page. Only load the runtime when requested.
async function loadHandDetector(onProgress) {
  const received = [0,0]
  async function bytesWithProgress(response,isModel,url){
    if(!response.body?.getReader) return new Uint8Array(await response.arrayBuffer())
    const reader=response.body.getReader()
    const expected=isModel?7819105:(url.includes('nosimd')?10647962:11453626)
    const buffer=new Uint8Array(expected)
    let length=0
    for(;;){
      const {value,done}=await reader.read()
      if(done)break
      buffer.set(value,length)
      length+=value.byteLength
      received[isModel?0:1]=length/expected
      onProgress?.(Math.floor(received[0]*39+received[1]*57))
    }
    if(length!==expected)throw new Error('incomplete download')
    return buffer
  }
  const origin = window.__handsOrigin || (/^https?:$/.test(location.protocol) ? location.origin : '');
  const local = origin && origin + '/hand-assets';
  const pkg = '@mediapipe/tasks-vision@0.10.32';
  const hosts = ['https://cdn.jsdelivr.net/npm/' + pkg, 'https://unpkg.com/' + pkg];
  const urls = (name, prefix = '') => [
    local && local + '/' + name, ...hosts.map(host => host + '/' + prefix + name)
  ].filter(Boolean);

  async function fallback(list, load, ms) {
    let error;
    for (const url of list) {
      const aborter = new AbortController();
      let timer;
      try {
        return await Promise.race([
          load(url, aborter.signal),
          new Promise((_, reject) => {
            timer = setTimeout(() => {
              aborter.abort();
              reject(new Error('timeout'));
            }, ms);
          })
        ]);
      } catch (err) { error = err; }
      finally { clearTimeout(timer); }
    }
    throw error;
  }

  // Download model and WASM concurrently. Reject HTML fallback pages from static hosts.
  const binary = (list, isModel) => fallback(list, async (url, signal) => {
    const response = await fetch(url, {
      signal, credentials: 'omit',
      integrity: isModel ? 'sha256-+8KjAIDDxVcJO13fwzRpgTLrNBBEzO4yLM+LzzYHzeE=' : ''
    });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const bytes = await bytesWithProgress(response,isModel,url);
    if (isModel ? bytes.length !== 7819105 : new DataView(bytes.buffer).getUint32(0) !== 0x0061736d) {
      throw new Error('invalid resource');
    }
    return bytes;
  }, 90000);
  const modelURLs = [
    local && local + '/hand_landmarker.task',
    'https://unpkg.com/ptmaker-vision-models@1.1.0/hand_landmarker.task',
    'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'
  ].filter(Boolean);
  const [runtime, model] = await Promise.all([
    (async () => {
      const sdk = await fallback(urls('vision_bundle.mjs'), url => import(/* @vite-ignore */ url), 16000);
      const name = await sdk.FilesetResolver.isSimdSupported() ? 'vision_wasm_internal' : 'vision_wasm_nosimd_internal';
      const wasm = await binary(urls(name + '.wasm', 'wasm/'), false);
      return { sdk, wasm, scripts: urls(name + '.js', 'wasm/') };
    })(),
    binary(modelURLs, true)
  ]);

  const wasmBinaryPath = URL.createObjectURL(new Blob([runtime.wasm], { type: 'application/wasm' }));
  try {
    // Script loading is separate so a CDN can replace an unavailable loader.
    await fallback(runtime.scripts, (src, signal) => new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.crossOrigin = 'anonymous';
      script.src = src;
      script.onload = () => {
        script.remove();
        if (typeof window.ModuleFactory === 'function') resolve();
        else reject(new Error('invalid loader'));
      };
      script.onerror = () => { script.remove(); reject(new Error('loader blocked')); };
      signal.addEventListener('abort', () => script.remove(), { once: true });
      document.head.append(script);
    }), 16000);
    return await runtime.sdk.HandLandmarker.createFromOptions({ wasmBinaryPath }, {
      baseOptions: { modelAssetBuffer: model, delegate: 'CPU' },
      runningMode: 'VIDEO', numHands: 1,
      minHandDetectionConfidence: 0.55, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5
    });
  } finally {
    URL.revokeObjectURL(wasmBinaryPath);
  }
}

// A turned palm looks narrow. Use its length as a second scale reference.
function fingerGap(points, aspect) {
  const span = (i, j) => Math.hypot((points[i].x - points[j].x) * aspect, points[i].y - points[j].y);
  return span(4, 8) / Math.max(span(5, 17), .9 * span(0, 9), 1e-5);
}

const PINCH_IN = .46, PINCH_OUT = .66;

// Test the spread relative to the palm and the knuckles. This also works when
// the hand is mirrored or tilted, and rejects two parallel fingers.
function fingersFormV(points, aspect) {
  const span = (i, j) => Math.hypot((points[i].x - points[j].x) * aspect, points[i].y - points[j].y);
  const scale = Math.max(span(5, 17), .9 * span(0, 9), 1e-5);
  const tips = span(8, 12);
  return Math.min(span(5, 8), span(9, 12)) > .45 * scale &&
    tips > Math.max(.40 * scale, 1.35 * span(5, 9), 1.09 * span(6, 10));
}

function indexPointsUp(points, aspect) {
  const span = (i, j) => Math.hypot((points[i].x - points[j].x) * aspect, points[i].y - points[j].y);
  const scale = Math.max(span(5, 17), .9 * span(0, 9), 1e-5);
  const rise = points[5].y - points[8].y;
  const clearance = Math.min(points[12].y, points[16].y, points[20].y) - points[8].y;
  return rise > .5 * scale && rise > .82 * span(5, 8) && clearance > .34 * scale;
}

// Use 3D only for curl and reach. Reconstructed fingertip depth is unreliable at contact.
function readHandPose(points, world, aspect, holding, gap = fingerGap(points, aspect), pending = null) {
  const p = world || points.map(({ x, y, z = 0 }) => ({ x, y: y / aspect, z }));
  const distance = (i, j) => Math.hypot(p[i].x - p[j].x, p[i].y - p[j].y, p[i].z - p[j].z);
  const palm = Math.max(distance(0, 9), distance(5, 17), 1e-5);
  let extended = 0, folded = 0, relaxed = 0, straightIndex = false, straightMiddle = false;
  for (const base of [5, 9, 13, 17]) {
    const pip = base + 1, dip = base + 2, tip = base + 3;
    const length = distance(base, pip) + distance(pip, dip) + distance(dip, tip);
    const straight = distance(base, tip) / length;
    const reach = (distance(0, tip) - distance(0, pip)) / palm;
    if (base === 5) straightIndex = straight > .87 && reach > .18;
    if (base === 9) straightMiddle = straight > .86 && reach > .16;
    if (straight > 0.8 && reach > 0.08) extended++;
    else if (straight < 0.73 || reach < -0.02) folded++;
    if (base !== 5 && reach > -.15 && straight > .58) relaxed++;
  }
  // A fist can also have touching tips. Check if index and thumb still reach beyond the palm.
  const reaching = distance(0, 8) > 1.08 * palm && distance(0, 4) > 1.02 * palm;
  if (folded >= 3 && extended === 0 && !(reaching && gap <= PINCH_OUT)) return 'close';
  if (holding) return gap >= PINCH_OUT - (pending === 'open' ? .04 : 0) ? 'open' : 'pinch';
  if (straightIndex && straightMiddle && folded === 2) {
    return gap > .55 && fingersFormV(points, aspect) ? 'snow' : null;
  }
  if (gap <= PINCH_IN + (pending === 'pinch' ? .04 : 0) && (relaxed >= 2 || reaching)) return 'pinch';
  if (extended >= 3 && gap > .55) return 'open';
  if (straightIndex && folded === 3 && gap > .60 && indexPointsUp(points, aspect)) return 'wish';
  return null;
}

// Track each held sign independently. A short gap pauses progress, but does
// not allow a sign that has already fired to repeat.
function signTimer(type, duration) {
  let elapsed = 0, last = -Infinity, away = null, active = false, sent = false;
  return {
    get progress() { return active ? elapsed / duration : 0; },
    get active() { return active; },
    get last() { return last; },
    miss(lost) {
      active = false;
      away = null;
      if (lost) { elapsed = 0; last = -Infinity; sent = false; }
    },
    update(next, time, dt) {
      if (next !== type) {
        active = false;
        if (away === null || dt > 250) away = time;
        if (time - away >= 210) { sent = false; elapsed = 0; }
        // Do not combine partial holds on either side of a different sign.
        if (!sent && (next === 'snow' || next === 'wish')) elapsed = 0;
        return false;
      }
      if (!sent) {
        if (time - last > 210) elapsed = 0;
        else if (active) elapsed = Math.min(duration, elapsed + dt);
      }
      last = time;
      away = null;
      active = true;
      if (sent || elapsed < duration) return false;
      sent = true;
      return true;
    }
  };
}

function trackHandGestures(onAction) {
  let x = 0.5, y = 0.5, seen = false, lastSeen = 0;
  let state = null, pending = null, pendingSince = 0, frames = 0;
  let gap = Infinity, freezeUntil = 0;
  const one = signTimer('wish', 500), two = signTimer('snow', 430);
  const emit = type => onAction({
    type, x, y, gap, pointing: one.active, wishProgress: one.progress,
    victory: two.active, snowProgress: two.progress
  });
  const clamp = v => Math.max(0, Math.min(1, v));
  return (result, time, aspect) => {
    const points = result.landmarks[0];
    if (!points) {
      pending = null;
      const lost = seen && time - lastSeen >= 650;
      one.miss(lost);
      two.miss(lost);
      if (lost) {
        state = null;
        seen = false;
        freezeUntil = 0;
        emit('lost');
      }
      return;
    }
    const previousGap = gap, dt = time - lastSeen;
    gap = fingerGap(points, aspect);
    const holding = state === 'pinch';
    const next = readHandPose(points, result.worldLandmarks?.[0], aspect, holding, gap, pending);
    const wish = one.update(next, time, dt);
    const snow = two.update(next, time, dt);
    // Preserve the point aimed at before the index curls toward the thumb.
    // A half-completed pinch releases the pointer automatically.
    const fresh = !seen || dt > 250;
    if (!fresh && !holding && previousGap > PINCH_OUT && gap < previousGap &&
        (gap <= PINCH_OUT || (gap < .9 && previousGap - gap > .15))) {
      freezeUntil = time + 260;
    }
    if (fresh || gap > .94) freezeUntil = 0;
    if (!holding && (fresh || (time >= freezeUntil && next !== 'pinch'))) {
      const targetX = clamp(1 - points[8].x), targetY = clamp(points[8].y);
      const speed = Math.hypot(targetX - x, targetY - y);
      const blend = fresh ? 1 : 1 - Math.exp(-dt / (speed > .05 ? 34 : 68));
      x += (targetX - x) * blend;
      y += (targetY - y) * blend;
    }
    seen = true;
    lastSeen = time;
    emit('move');
    if (one.active || two.active) {
      pending = null;
      if (wish || snow) {
        state = next;
        emit(next);
      }
      return;
    }
    if (!next || next === state) { pending = null; return; }
    if (next !== pending || dt > 250) { pending = next; pendingSince = time; frames = 1; return; }
    frames++;
    const age = time - pendingSince;
    // Ignore brief fingertip overlap when changing out of a held sign.
    if (next === 'pinch' && time - Math.max(one.last, two.last) < 195) return;
    if (frames < (next === 'close' ? 3 : 2) || age < (next === 'close' ? 135 : 75)) return;
    const previous = state;
    state = next;
    pending = null;
    if (previous === 'pinch') { freezeUntil = 0; emit('release'); }
    if (previous !== 'pinch' || next !== 'open') emit(next);
  };
}

export async function startHands({ onAction, onStatus = () => {}, onProgress }) {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('当前页面无法使用摄像头，请用浏览器打开 HTTPS 网址。');
  }
  onStatus('正在加载手势识别，首次稍久…');
  let detector;
  try { detector = await loadHandDetector(onProgress); }
  catch (err) {
    console.warn('Hand model unavailable', err);
    throw new Error('手势模型加载失败，请检查网络后重试。');
  }
  const video = document.createElement('video');
  video.playsInline = true;
  video.muted = true;
  video.autoplay = true;
  video.setAttribute('aria-hidden', 'true');
  video.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
  let stream, raf, stopped = false, lastTime = -Infinity, previousFrame = -1;
  const update = trackHandGestures(onAction);
  function stop() {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(raf);
    window.removeEventListener('pagehide', stop);
    stream?.getTracks().forEach(track => track.stop());
    video.pause();
    video.srcObject = null;
    video.remove();
    detector.close();
  }
  function interrupt() {
    if (stopped) return;
    stop();
    onAction({ type: 'lost', x: 0.5, y: 0.5 });
    onStatus('摄像头已中断，请重新开启手势识别。');
  }
  function tick(now) {
    if (stopped) return;
    raf = requestAnimationFrame(tick);
    if (video.readyState < 2 || video.currentTime === previousFrame || now - lastTime < 48) return;
    lastTime = now;
    previousFrame = video.currentTime;
    let result;
    try { result = detector.detectForVideo(video, now); }
    catch (err) { console.warn('Hand tracking stopped', err); interrupt(); return; }
    update(result, now, video.videoWidth / video.videoHeight);
  }
  onStatus('请允许使用摄像头');
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24 } },
      audio: false
    });
    video.srcObject = stream;
    document.body.append(video);
    await video.play();
  } catch (err) {
    stop();
    if (err.name === 'NotAllowedError' || err.name === 'SecurityError') {
      throw new Error('摄像头未获授权，请在浏览器中允许摄像头访问。');
    }
    if (err.name === 'NotFoundError') throw new Error('没有找到摄像头，请检查设备连接。');
    throw new Error('摄像头无法启动，请检查是否被其他应用占用。');
  }
  stream.getVideoTracks()[0].addEventListener('ended', interrupt, { once: true });
  window.addEventListener('pagehide', stop, { once: true });
  raf = requestAnimationFrame(tick);
  onStatus('手势已开启，请把手掌放在镜头前');
  return { stop };
}
