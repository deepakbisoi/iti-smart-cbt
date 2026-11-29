// Exam monitoring. Camera and microphone are analysed on the student's device only;
// nothing is recorded or uploaded. Only the warning type is sent to the server.

export type ViolationKind = "tab_switch" | "fullscreen_exit" | "no_face" | "multiple_faces" | "movement" | "camera_off" | "talking";

export const VIOLATION_TEXT: Record<ViolationKind, string> = {
  tab_switch: "You left the examination screen.",
  fullscreen_exit: "You left full screen mode.",
  no_face: "Your face is not visible. Look at the screen.",
  multiple_faces: "More than one person is visible.",
  movement: "Too much movement. Sit still and face the screen.",
  camera_off: "The camera is off or covered.",
  talking: "Talking or loud sound was detected.",
};

export type Status = { camera: boolean; model: boolean; faces: number | null; level: number; mic: boolean };

type FaceApi = typeof import("@vladmandic/face-api");

export class Monitor {
  readonly video: HTMLVideoElement;
  status: Status = { camera: false, model: false, faces: null, level: 0, mic: false };
  private stream: MediaStream | null = null;
  private audio: AudioContext | null = null;
  private faceapi: FaceApi | null = null;
  private timers: ReturnType<typeof setTimeout>[] = [];
  private armed = false;
  private stopped = false;
  private since: Partial<Record<string, number>> = {};
  private lastWarn: Partial<Record<ViolationKind, number>> = {};
  private home: { x: number; y: number } | null = null;
  private previous: { x: number; y: number } | null = null;
  private jumps: number[] = [];
  private lastAny = 0;
  private noise: number[] = [];
  private loud: number[] = [];

  constructor(private opts: { camera: boolean; mic: boolean; onViolation: (k: ViolationKind) => void; onStatus: (s: Status) => void }) {
    this.video = document.createElement("video");
    this.video.muted = true; this.video.playsInline = true; this.video.autoplay = true;
  }

  /** Must be called from a button tap so the browser allows camera and sound. */
  async start() {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser cannot use the camera. Use an up-to-date Chrome.");
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: this.opts.camera ? { facingMode: "user", width: { ideal: 320 }, height: { ideal: 240 } } : false,
        audio: this.opts.mic ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false } : false,
      });
    } catch {
      throw new Error("Camera or microphone permission was not given. Allow it in the browser settings (lock icon near the address) and try again.");
    }
    if (this.stopped) { this.stream.getTracks().forEach(t => t.stop()); return; }
    if (this.opts.camera) {
      this.video.srcObject = new MediaStream(this.stream.getVideoTracks());
      await this.video.play().catch(() => {});
      this.status.camera = true;
      const faceapi = (await import("@vladmandic/face-api/dist/face-api.esm.js")) as unknown as FaceApi;
      await faceapi.nets.tinyFaceDetector.loadFromUri("/models");
      this.faceapi = faceapi; this.status.model = true;
      this.faceLoop();
    }
    if (this.opts.mic) this.listen();
    this.emit();
  }

  /** Start counting warnings (a few seconds after the exam opens). */
  arm(delay = 10000) {
    this.timers.push(setTimeout(() => { this.armed = true; this.since = {}; this.loud = []; this.jumps = []; this.home = this.previous; }, delay));
  }

  stop() {
    this.stopped = true; this.armed = false;
    this.timers.forEach(clearTimeout);
    this.stream?.getTracks().forEach(t => t.stop());
    this.audio?.close().catch(() => {});
  }

  private emit() { this.opts.onStatus({ ...this.status }); }

  private warn(kind: ViolationKind) {
    const now = Date.now();
    // one incident must not use up several warnings
    if (!this.armed || now - this.lastAny < 20000 || now - (this.lastWarn[kind] || 0) < 60000) return;
    this.lastWarn[kind] = now; this.lastAny = now;
    this.opts.onViolation(kind);
  }

  /** Warn only when a condition lasts for the given time. */
  private held(key: ViolationKind, on: boolean, ms: number) {
    if (!on) { delete this.since[key]; return; }
    this.since[key] ??= Date.now();
    if (Date.now() - this.since[key]! >= ms) { delete this.since[key]; this.warn(key); }
  }

  private faceLoop() {
    const small = document.createElement("canvas"); small.width = 32; small.height = 24;
    const pen = small.getContext("2d", { willReadFrequently: true });
    const run = async () => {
      if (this.stopped || !this.faceapi) return;
      try {
        const track = this.stream?.getVideoTracks()[0];
        let dark = !track || track.readyState !== "live" || track.muted;
        if (!dark && pen && this.video.readyState >= 2) {
          pen.drawImage(this.video, 0, 0, 32, 24);
          const px = pen.getImageData(0, 0, 32, 24).data;
          let sum = 0; for (let i = 0; i < px.length; i += 4) sum += px[i] + px[i + 1] + px[i + 2];
          dark = sum / (32 * 24 * 3) < 12;
        }
        this.status.camera = !dark;
        this.held("camera_off", dark && !document.hidden, 15000);
        if (!dark && this.video.readyState >= 2 && !document.hidden) {
          const found = await this.faceapi.detectAllFaces(this.video, new this.faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.45 }));
          if (this.stopped) return;
          this.status.faces = found.length;
          this.held("no_face", found.length === 0, 15000);
          this.held("multiple_faces", found.length > 1, 5000);
          if (found.length === 1) {
            const w = this.video.videoWidth || 320;
            const b = found[0].box, at = { x: (b.x + b.width / 2) / w, y: (b.y + b.height / 2) / w };
            const far = (p: { x: number; y: number } | null) => p ? Math.hypot(at.x - p.x, at.y - p.y) : 0;
            const now = Date.now();
            if (far(this.previous) > 0.12) this.jumps.push(now);
            this.jumps = this.jumps.filter(t => now - t < 12000);
            this.home ??= at;
            this.held("movement", far(this.home) > 0.3, 10000);
            if (this.jumps.length >= 6) { this.jumps = []; this.warn("movement"); }
            this.previous = at;
          }
        } else { this.status.faces = null; delete this.since.no_face; delete this.since.multiple_faces; }
        this.emit();
      } catch { /* one bad frame: try the next */ }
      if (!this.stopped) this.timers.push(setTimeout(run, 800));
    };
    run();
  }

  private listen() {
    const Ctx = window.AudioContext;
    this.audio = new Ctx(); this.audio.resume().catch(() => {});
    const source = this.audio.createMediaStreamSource(new MediaStream(this.stream!.getAudioTracks()));
    const analyser = this.audio.createAnalyser(); analyser.fftSize = 1024; source.connect(analyser);
    const data = new Float32Array(analyser.fftSize);
    this.status.mic = true;
    let n = 0;
    const run = () => {
      if (this.stopped) return;
      analyser.getFloatTimeDomainData(data);
      const rms = Math.sqrt(data.reduce((s, v) => s + v * v, 0) / data.length);
      if (this.noise.length < 30) this.noise.push(rms); // first 3 seconds: room noise
      const room = [...this.noise].sort((a, b) => a - b)[Math.floor(this.noise.length / 2)] || 0;
      const limit = Math.min(0.2, Math.max(0.05, room * 3));
      const now = Date.now();
      if (this.armed && rms > limit) this.loud.push(now);
      this.loud = this.loud.filter(t => now - t < 8000);
      if (this.loud.length >= 25) { this.loud = []; this.warn("talking"); } // about 2.5 s of sound within 8 s
      this.status.level = Math.min(1, rms / (limit * 1.5));
      this.status.mic = this.stream?.getAudioTracks()[0]?.readyState === "live";
      if (++n % 5 === 0) this.emit();
      this.timers.push(setTimeout(run, 100));
    };
    run();
  }
}

/** Beep / siren made by the browser. unlockSound() must run on a button tap first. */
let sound: AudioContext | null = null;
export function unlockSound() {
  try { sound ??= new AudioContext(); sound.resume().catch(() => {}); } catch { /* no sound available */ }
}
export function alarm(seconds: number) {
  if (!sound) return;
  const o = sound.createOscillator(), g = sound.createGain(), t = sound.currentTime;
  o.type = "square"; g.gain.value = 0.25; o.connect(g); g.connect(sound.destination);
  for (let i = 0; i < seconds * 2; i++) o.frequency.setValueAtTime(i % 2 ? 660 : 990, t + i * 0.5);
  o.start(t); o.stop(t + seconds);
  navigator.vibrate?.([400, 150, 400]);
}
