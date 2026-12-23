import {loadVision} from './vision.js'

// The two models share a single camera. Only model files are requested.
async function loadHandDetector(onProgress) {
  const {sdk, files, model} = await loadVision('hand', onProgress);
  return sdk.HandLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetBuffer: model, delegate: 'CPU' },
    runningMode: 'VIDEO', numHands: 1,
    minHandDetectionConfidence: 0.55, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5
  });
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
  let extended = 0, folded = 0, otherFolded = 0, relaxed = 0, straightIndex = false, straightMiddle = false;
  for (const base of [5, 9, 13, 17]) {
    const pip = base + 1, dip = base + 2, tip = base + 3;
    const length = distance(base, pip) + distance(pip, dip) + distance(dip, tip);
    const straight = distance(base, tip) / length;
    const reach = (distance(0, tip) - distance(0, pip)) / palm;
    if (base === 5) straightIndex = straight > .87 && reach > .18;
    if (base === 9) straightMiddle = straight > .86 && reach > .16;
    if (straight > 0.8 && reach > 0.08) extended++;
    else if (straight < 0.73 || reach < -0.02) {
      folded++;
      if (base !== 5) otherFolded++;
    }
    if (base !== 5 && reach > -.15 && straight > .58) relaxed++;
  }
  // The three free fingers curl into the palm in a finger heart, but
  // ordinarily stay relaxed in a photo pinch. The tips must also stand
  // clear of those curled fingers. Test along the wrist-knuckle axis so
  // left/right hands and a tilted wrist both work.
  if (otherFolded === 3 && gap < .64 && distance(0, 4) > 1.10 * palm) {
    const dx = (points[9].x - points[0].x) * aspect;
    const dy = points[9].y - points[0].y;
    const norm = Math.max(dx * dx + dy * dy, 1e-5);
    const height = i => ((points[i].x - points[0].x) * aspect * dx + (points[i].y - points[0].y) * dy) / norm;
    const thumb = height(4), index = height(8);
    const tips = Math.min(thumb, index);
    const curled = Math.max(height(12), height(16), height(20));
    const crossing = Math.hypot((points[3].x - points[7].x) * aspect, points[3].y - points[7].y);
    if (tips > 1.04 && thumb > 1.20 && tips > curled + .20 && crossing < .47 * Math.sqrt(norm)) {
      return 'heart';
    }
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
        if (!sent && (next === 'snow' || next === 'wish' || next === 'heart')) elapsed = 0;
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
  let gap = Infinity, freezeUntil = 0, tilt = 0;
  const one = signTimer('wish', 500), two = signTimer('snow', 430), heart = signTimer('heart', 380);
  const emit = type => onAction({
    type, x, y, gap, tilt, pointing: one.active, wishProgress: one.progress,
    victory: two.active, snowProgress: two.progress,
    heartReady: heart.active, heartProgress: heart.progress
  });
  const clamp = v => Math.max(0, Math.min(1, v));
  return (result, time, aspect) => {
    const points = result.landmarks[0];
    if (!points) {
      pending = null;
      const lost = seen && time - lastSeen >= 650;
      one.miss(lost);
      two.miss(lost);
      heart.miss(lost);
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
    const love = heart.update(next, time, dt);
    // Preserve the point aimed at before the index curls toward the thumb.
    // A half-completed pinch releases the pointer automatically.
    const fresh = !seen || dt > 250;
    if (!fresh && !holding && previousGap > PINCH_OUT && gap < previousGap &&
        (gap <= PINCH_OUT || (gap < .9 && previousGap - gap > .15))) {
      freezeUntil = time + 260;
    }
    if (fresh || gap > .94) freezeUntil = 0;
    if (!holding && (fresh || heart.active || (time >= freezeUntil && next !== 'pinch'))) {
      const targetX = clamp(1 - points[8].x), targetY = clamp(points[8].y);
      const speed = Math.hypot(targetX - x, targetY - y);
      const blend = fresh ? 1 : 1 - Math.exp(-dt / (speed > .05 ? 34 : 68));
      x += (targetX - x) * blend;
      y += (targetY - y) * blend;
    }
    // Keep the selection point steady during a pinch, but allow the wand to
    // follow the finger's own direction, even when its tip stays still.
    const run = (points[5].x - points[8].x) * aspect;
    const rise = points[5].y - points[8].y;
    const span = Math.hypot((points[0].x - points[9].x) * aspect, points[0].y - points[9].y);
    const lean = Math.atan2(run, Math.max(span * .48, rise)) * 180 / Math.PI;
    const desired = Math.max(-52, Math.min(52, lean));
    tilt += (desired - tilt) * (fresh ? 1 : 1 - Math.exp(-dt / 76));
    seen = true;
    lastSeen = time;
    emit('move');
    if (one.active || two.active || heart.active) {
      pending = null;
      if (wish || snow || love) {
        // A crossed index may briefly register as a photo pinch while
        // forming the heart. Release it only once the heart is stable.
        if (holding) { freezeUntil = 0; emit('release'); }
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
    if (next === 'pinch' && time - Math.max(one.last, two.last, heart.last) < 195) return;
    if (frames < (next === 'close' ? 3 : 2) || age < (next === 'close' ? 135 : 75)) return;
    const previous = state;
    state = next;
    pending = null;
    if (previous === 'pinch') { freezeUntil = 0; emit('release'); }
    if (previous !== 'pinch' || next !== 'open') emit(next);
  };
}

// Estimate movement relative to the screen and the first comfortable
// viewing distance. This remains active even when no hands are visible.
function trackViewpoint(onAction) {
  let anchor, baseline, lastSeen = -Infinity, lastTime = 0, x = 0, z = 0;
  const axis = n => Math.sign(n) * Math.min(1, Math.max(0, Math.abs(n) - .035) / .965);
  return (faces, now, width, height) => {
    const dt = Math.min(160, now - lastTime);
    lastTime = now;
    if (now - lastSeen > 850) anchor = null;
    let best = null, bestScore = -Infinity;
    for (const face of faces) {
      const [a,b,nose] = face.keypoints;
      if (!a || !b || !nose) continue;
      const center = (a.x + b.x) * .4 + nose.x * .2;
      const eyes = Math.hypot((b.x - a.x) * width, (b.y - a.y) * height);
      // Blend the eye span with the box dimension to reduce false zoom
      // when turning one's head. The scale is independent of resolution.
      const size = (eyes + (face.boundingBox?.width ?? 2 * eyes) * .5) / Math.min(width, height);
      if (!Number.isFinite(center) || !(size > .035)) continue;
      const delta = Math.abs(center - (anchor?.center ?? .5));
      if (anchor && delta > .30) continue;
      const score = size - delta * (anchor ? 1.6 : .32);
      if (score > bestScore) { best = {center, size}; bestScore = score; }
    }
    if (best) {
      if (!anchor) baseline = best.size;
      anchor = best;
      lastSeen = now;
    } else if (now - lastSeen < 300 || (x === 0 && z === 0)) return;
    const targetX = best ? axis((.5 - best.center) * 3.25) : 0;
    const targetZ = best ? axis(Math.log(best.size / baseline) * 2.1) : 0;
    x += (targetX - x) * (1 - Math.exp(-dt / (best ? 100 : 240)));
    z += (targetZ - z) * (1 - Math.exp(-dt / (best ? 165 : 240)));
    if (!best && Math.abs(x) + Math.abs(z) < .005) x = z = 0;
    onAction({ type: 'parallax', x, z });
  };
}

export async function startHands({ onAction, onStatus = () => {}, onProgress }) {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('当前页面无法使用摄像头，请用浏览器打开 HTTPS 网址。');
  }
  onStatus('正在加载手势识别，首次稍久…');
  let detector, faceDetector;
  try { detector = await loadHandDetector(onProgress); }
  catch (err) {
    console.warn('Hand model unavailable', err);
    throw new Error('手势模型加载失败，请检查网络后重试。');
  }
  if (document.hidden) {
    detector.close();
    throw new Error('回到页面后，请重新开启手势。');
  }
  const video = document.createElement('video');
  video.playsInline = true;
  video.muted = true;
  video.autoplay = true;
  video.setAttribute('aria-hidden', 'true');
  video.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
  let stream, raf, stopped = false, lastTime = -Infinity, previousFrame = -1, lastFace = -Infinity;
  const update = trackHandGestures(onAction);
  const viewpoint = trackViewpoint(onAction);
  const resetView = () => onAction({ type: 'parallax', x: 0, z: 0 });
  function stop() {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(raf);
    window.removeEventListener('pagehide', stop);
    stream?.getTracks().forEach(track => track.stop());
    video.pause();
    video.srcObject = null;
    video.remove();
    detector?.close();
    faceDetector?.close();
    resetView();
  }
  function interrupt() {
    if (stopped) return;
    stop();
    onAction({ type: 'lost', x: 0.5, y: 0.5 });
    onStatus('摄像头已中断，请重新开启手势识别。');
  }
  async function startViewpoint() {
    const {sdk, files, model} = await loadVision('detector');
    if (stopped) return;
    const task = await sdk.FaceDetector.createFromOptions(files, {
      baseOptions: { modelAssetBuffer: model, delegate: 'CPU' },
      runningMode: 'VIDEO', minDetectionConfidence: .58
    });
    if (stopped) task.close();
    else faceDetector = task;
  }
  function faceUnavailable() {
    if (stopped) return;
    faceDetector?.close();
    faceDetector = null;
    resetView();
    onStatus('暂时无法跟随移动，其他手势仍可使用。');
  }
  let handErrors = 0;
  function tick(now) {
    if (stopped) return;
    raf = requestAnimationFrame(tick);
    if (video.readyState < 2 || video.currentTime === previousFrame || now - lastTime < 48) return;
    lastTime = now;
    previousFrame = video.currentTime;
    if (detector) {
      let result;
      try {
        result = detector.detectForVideo(video, now);
        handErrors = 0;
      } catch {
        if (++handErrors >= 3) {
          if (!faceDetector) { interrupt(); return; }
          detector.close();
          detector = null;
          onAction({ type: 'lost', x: .5, y: .5 });
          onStatus('仍在跟随移动，请重新开启手势以恢复手势识别。');
        }
      }
      if (result) update(result, now, video.videoWidth / video.videoHeight);
    }
    // Head movement is slower than a pinch. Limit the second model to 12 Hz.
    if (faceDetector && now - lastFace >= 83) {
      lastFace = now;
      let result;
      try { result = faceDetector.detectForVideo(video, now); }
      catch { if (detector) faceUnavailable(); else interrupt(); return; }
      viewpoint(result.detections, now, video.videoWidth, video.videoHeight);
    }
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
  if (document.hidden) {
    stop();
    throw new Error('回到页面后，请重新开启手势。');
  }
  stream.getVideoTracks()[0].addEventListener('ended', interrupt, { once: true });
  window.addEventListener('pagehide', stop, { once: true });
  raf = requestAnimationFrame(tick);
  onStatus('手势已开启，左右移动或向镜头比心');
  startViewpoint().catch(faceUnavailable);
  return { stop };
}
