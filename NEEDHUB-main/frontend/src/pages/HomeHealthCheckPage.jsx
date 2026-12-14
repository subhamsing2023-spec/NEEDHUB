import { useRef, useState } from 'react';
import {
  AlertTriangle, Camera, CheckCircle2, Home, Info,
  Loader2, Trash2, UploadCloud, Video, Wrench, X, Zap,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../api';
import MarketplaceLayout from '../layouts/MarketplaceLayout';

// ── constants ────────────────────────────────────────────────────────────────
const ALLOWED_IMAGE = ['image/jpeg', 'image/png', 'image/webp'];
const ALLOWED_VIDEO = ['video/mp4', 'video/quicktime', 'video/x-msvideo', 'video/webm'];
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;   // 10 MB
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;   // 50 MB

const CHECKS = [
  { icon: Home,         title: 'Structural Inspection',  desc: 'Identify cracks, dampness, seepage, and wall damage.' },
  { icon: Zap,          title: 'Electrical & Wiring',    desc: 'Spot exposed wires, overloaded circuits, and faulty fittings.' },
  { icon: Wrench,       title: 'Plumbing & Water',       desc: 'Detect leaks, pipe corrosion, and drainage issues.' },
  { icon: CheckCircle2, title: 'General Maintenance',    desc: 'Review doors, windows, flooring, and paint conditions.' },
];

const SEVERITY_CLASS = { high: 'hhc-severity-high', medium: 'hhc-severity-medium', low: 'hhc-severity-low', info: 'hhc-severity-info' };
const SEVERITY_LABEL = { high: 'High priority', medium: 'Medium priority', low: 'Low priority', info: 'Info' };

// ── helpers ──────────────────────────────────────────────────────────────────
function validateFile(file) {
  const isImage = ALLOWED_IMAGE.includes(file.type);
  const isVideo = ALLOWED_VIDEO.includes(file.type);
  if (!isImage && !isVideo) {
    return 'Unsupported format. Upload a JPEG, PNG, or WebP image, or an MP4, MOV, or WebM video.';
  }
  if (isImage && file.size > MAX_IMAGE_BYTES) return 'Image must be under 10 MB.';
  if (isVideo && file.size > MAX_VIDEO_BYTES) return 'Video must be under 50 MB.';
  return null;
}

// ── upload zone sub-component ────────────────────────────────────────────────
function UploadZone({ onFile }) {
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef(null);

  const handleFiles = (files) => {
    const file = files[0];
    if (!file) return;
    const err = validateFile(file);
    if (err) { toast.error(err); return; }
    onFile(file);
  };

  return (
    <div
      className={`hhc-upload-zone${dragOver ? ' drag-over' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => { e.preventDefault(); setDragOver(false); handleFiles(e.dataTransfer.files); }}
      onClick={() => fileRef.current?.click()}
      role="button"
      tabIndex={0}
      aria-label="Upload photo or video"
      onKeyDown={(e) => e.key === 'Enter' && fileRef.current?.click()}
    >
      <UploadCloud size={36} className="hhc-upload-zone-icon" />
      <strong>Drag &amp; drop or click to upload</strong>
      <span>Photo (JPEG, PNG, WebP · max 10 MB) or Video (MP4, MOV, WebM · max 50 MB)</span>
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/x-msvideo,video/webm"
        style={{ display: 'none' }}
        onChange={(e) => handleFiles(e.target.files)}
      />
    </div>
  );
}

// ── camera capture sub-component ─────────────────────────────────────────────
function CameraCapture({ mode, onCapture, onClose }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const mediaRef = useRef(null);
  const chunksRef = useRef([]);
  const [recording, setRecording] = useState(false);
  const [started, setStarted] = useState(false);
  const [error, setError] = useState('');

  const start = async () => {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: mode === 'video',
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }
      setStarted(true);
    } catch {
      setError('Camera access denied. Allow camera permission in your browser settings.');
    }
  };

  const stop = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0);
    canvas.toBlob((blob) => {
      stop();
      const file = new File([blob], `capture-${Date.now()}.jpg`, { type: 'image/jpeg' });
      onCapture(file);
    }, 'image/jpeg', 0.92);
  };

  const startRecording = () => {
    if (!streamRef.current) return;
    chunksRef.current = [];
    const mr = new MediaRecorder(streamRef.current, { mimeType: 'video/webm' });
    mr.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
    mr.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: 'video/webm' });
      stop();
      const file = new File([blob], `recording-${Date.now()}.webm`, { type: 'video/webm' });
      onCapture(file);
    };
    mr.start();
    mediaRef.current = mr;
    setRecording(true);
  };

  const stopRecording = () => {
    mediaRef.current?.stop();
    setRecording(false);
  };

  return (
    <div className="hhc-camera-overlay" role="dialog" aria-label="Camera capture">
      <div className="hhc-camera-modal">
        <div className="hhc-camera-header">
          <strong>{mode === 'video' ? 'Record Video' : 'Take Photo'}</strong>
          <button className="hhc-camera-close" type="button" onClick={() => { stop(); onClose(); }} aria-label="Close camera"><X size={18} /></button>
        </div>

        {error && <p className="form-error" style={{ margin: '12px 16px 0' }}>{error}</p>}

        <div className="hhc-camera-preview">
          <video ref={videoRef} muted playsInline className="hhc-camera-video" />
          {!started && !error && (
            <div className="hhc-camera-start-overlay">
              <button className="btn btn-primary" type="button" onClick={start}>
                <Camera size={16} /> Open Camera
              </button>
            </div>
          )}
        </div>

        {started && (
          <div className="hhc-camera-controls">
            {mode === 'photo' && (
              <button className="btn btn-primary hhc-shutter-btn" type="button" onClick={capturePhoto}>
                <Camera size={16} /> Capture Photo
              </button>
            )}
            {mode === 'video' && !recording && (
              <button className="btn btn-primary" type="button" onClick={startRecording}>
                <Video size={16} /> Start Recording
              </button>
            )}
            {mode === 'video' && recording && (
              <button className="btn hhc-stop-btn" type="button" onClick={stopRecording}>
                <span className="hhc-rec-dot" /> Stop &amp; Analyse
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ── preview sub-component ─────────────────────────────────────────────────────
function FilePreview({ file, onRemove }) {
  const isVideo = file.type.startsWith('video/');
  const url = URL.createObjectURL(file);
  const sizeMB = (file.size / (1024 * 1024)).toFixed(1);

  return (
    <div className="hhc-preview-card">
      <div className="hhc-preview-media">
        {isVideo
          ? <video src={url} controls className="hhc-preview-video" />
          : <img src={url} alt="Upload preview" className="hhc-preview-img" />}
      </div>
      <div className="hhc-preview-info">
        <span className="hhc-preview-name">{file.name}</span>
        <span className="hhc-preview-meta">{isVideo ? 'Video' : 'Image'} · {sizeMB} MB</span>
      </div>
      <button className="hhc-preview-remove" type="button" onClick={onRemove} aria-label="Remove file">
        <Trash2 size={16} />
      </button>
    </div>
  );
}

// ── results sub-component ─────────────────────────────────────────────────────
function AnalysisResults({ result, onReset }) {
  const { issues, thumbnailUrl, fileType, rawTags } = result;
  const hasIssues = issues.some((i) => i.severity !== 'info');

  return (
    <div className="hhc-results">
      <div className="hhc-results-header">
        <div className="hhc-results-thumb">
          <img src={thumbnailUrl} alt="Analysed frame" />
          {fileType === 'video' && <span className="hhc-video-badge"><Video size={12} /> Video</span>}
        </div>
        <div>
          <h2 className="hhc-results-title">
            {hasIssues ? 'Issues Detected' : 'Analysis Complete'}
          </h2>
          <p className="hhc-results-sub">
            {issues.length} area{issues.length !== 1 ? 's' : ''} identified · AI confidence based on visual pattern matching
          </p>
          {rawTags.length > 0 && (
            <div className="hhc-raw-tags">
              {rawTags.slice(0, 10).map((tag) => (
                <span className="hhc-tag" key={tag}>{tag}</span>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="hhc-issues-list">
        {issues.map((issue, i) => (
          <article className={`hhc-issue-card ${SEVERITY_CLASS[issue.severity] || ''}`} key={i}>
            <div className="hhc-issue-top">
              <div className="hhc-issue-icon-wrap">
                {issue.severity === 'high' && <AlertTriangle size={18} />}
                {issue.severity === 'medium' && <AlertTriangle size={18} />}
                {issue.severity === 'low' && <Info size={18} />}
                {issue.severity === 'info' && <CheckCircle2 size={18} />}
              </div>
              <div className="hhc-issue-body">
                <strong className="hhc-issue-title">{issue.issue}</strong>
                <span className="hhc-issue-severity">{SEVERITY_LABEL[issue.severity] || issue.severity}</span>
              </div>
            </div>
            <p className="hhc-issue-advice">{issue.advice}</p>
            <div className="hhc-issue-footer">
              <span className="hhc-issue-service">Recommended: <strong>{issue.service}</strong></span>
              <Link
                className="btn btn-soft hhc-book-btn"
                to={`/services?category=${encodeURIComponent(issue.category)}`}
              >
                Find Professionals
              </Link>
            </div>
          </article>
        ))}
      </div>

      <div className="hhc-results-actions">
        <button className="btn btn-primary" type="button" onClick={onReset}>
          <Camera size={15} /> Analyse Another
        </button>
        <Link className="btn btn-soft" to="/services">Browse All Services</Link>
      </div>
    </div>
  );
}

// ── main page ─────────────────────────────────────────────────────────────────
export default function HomeHealthCheckPage() {
  const [file, setFile] = useState(null);
  const [cameraMode, setCameraMode] = useState(null); // 'photo' | 'video' | null
  const [analysing, setAnalysing] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const handleFile = (f) => {
    setFile(f);
    setResult(null);
    setError('');
  };

  const handleRemove = () => {
    setFile(null);
    setResult(null);
    setError('');
  };

  const handleAnalyse = async () => {
    if (!file) return;
    setAnalysing(true);
    setError('');
    const form = new FormData();
    form.append('file', file);
    try {
      const { data } = await api.post('/home-check/analyse', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setResult(data.data);
    } catch (err) {
      const msg = err.response?.data?.message || 'Analysis failed. Please try again.';
      setError(msg);
      toast.error(msg);
    } finally {
      setAnalysing(false);
    }
  };

  const handleReset = () => {
    setFile(null);
    setResult(null);
    setError('');
  };

  return (
    <MarketplaceLayout>
      <main className="page-shell info-page">

        {/* ── Hero ── */}
        <section className="hhc-hero">
          <div className="hhc-hero-icon"><Camera size={36} /></div>
          <span className="kicker">AI-Powered</span>
          <h1 className="hhc-hero-heading">AI Home Health Check</h1>
          <p className="hhc-hero-sub">
            Upload a photo or video of any part of your home. Our AI identifies maintenance issues,
            recommends the right service, and connects you to a trusted NEEDHUB professional in Odisha.
          </p>
        </section>

        {/* ── Upload widget ── */}
        <section className="hhc-upload-section">

          {/* Results view */}
          {result && <AnalysisResults result={result} onReset={handleReset} />}

          {/* Upload view */}
          {!result && (
            <>
              {/* File preview or drop zone */}
              {file
                ? <FilePreview file={file} onRemove={handleRemove} />
                : <UploadZone onFile={handleFile} />}

              {/* Camera / record buttons */}
              <div className="hhc-capture-row">
                <button
                  className="btn btn-soft hhc-capture-btn"
                  type="button"
                  onClick={() => setCameraMode('photo')}
                >
                  <Camera size={16} /> Take Photo
                </button>
                <button
                  className="btn btn-soft hhc-capture-btn"
                  type="button"
                  onClick={() => setCameraMode('video')}
                >
                  <Video size={16} /> Record Video
                </button>
              </div>

              {/* Error */}
              {error && (
                <p className="form-error hhc-error" role="alert">{error}</p>
              )}

              {/* Analyse button */}
              {file && !analysing && (
                <button
                  className="btn btn-primary hhc-analyse-btn"
                  type="button"
                  onClick={handleAnalyse}
                >
                  <Camera size={16} /> Analyse Now
                </button>
              )}
              {analysing && (
                <div className="hhc-loading" role="status" aria-live="polite">
                  <Loader2 size={22} className="hhc-spinner" />
                  <span>Uploading and analysing… this may take a few seconds</span>
                </div>
              )}
            </>
          )}
        </section>

        {/* Camera modal */}
        {cameraMode && (
          <CameraCapture
            mode={cameraMode}
            onCapture={(f) => { setCameraMode(null); handleFile(f); }}
            onClose={() => setCameraMode(null)}
          />
        )}

        {/* ── Static sections — unchanged ── */}
        <section className="hhc-checks-section">
          <h2 className="hhc-section-heading">What We Analyse</h2>
          <div className="hhc-checks-grid">
            {CHECKS.map(({ icon: Icon, title, desc }) => (
              <article className="hhc-check-card" key={title}>
                <span className="hhc-check-icon"><Icon size={22} /></span>
                <strong>{title}</strong>
                <p>{desc}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="hhc-steps-section">
          <h2 className="hhc-section-heading">How It Works</h2>
          <ol className="hhc-steps-list">
            <li><strong>Take a photo or video</strong> of the area you want checked.</li>
            <li><strong>Upload it</strong> using the upload zone or camera buttons above.</li>
            <li><strong>AI analyses</strong> the image or video and identifies potential issues.</li>
            <li><strong>Book a service</strong> from our verified NEEDHUB professionals.</li>
          </ol>
        </section>

        <section className="hhc-cta-section">
          <p>Browse all available home services offered by verified professionals in Odisha.</p>
          <Link className="btn btn-primary" to="/services">Find Home Services</Link>
        </section>

      </main>
    </MarketplaceLayout>
  );
}
