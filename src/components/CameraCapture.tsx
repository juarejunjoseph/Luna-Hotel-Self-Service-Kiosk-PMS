import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Camera, Check, RotateCcw, ScanLine, Upload, X } from 'lucide-react';

interface CameraCaptureProps {
  title: string;
  facingMode: 'environment' | 'user';
  value: string | null;
  onChange: (dataUrl: string | null) => void;
  labels: {
    openCamera: string;
    uploadFallback: string;
    captureBtn: string;
    retakeBtn: string;
    photoCaptured: string;
    idGuideHint: string;
    faceGuideHint: string;
    scanningLabel: string;
    cancelLabel: string;
  };
}

function resizeImageToDataUrl(
  source: HTMLVideoElement | HTMLImageElement,
  srcWidth: number,
  srcHeight: number,
  mirror = false
): string {
  const maxDim = 960;
  let width = srcWidth || 640;
  let height = srcHeight || 480;
  if (width > maxDim || height > maxDim) {
    const ratio = Math.min(maxDim / width, maxDim / height);
    width = Math.round(width * ratio);
    height = Math.round(height * ratio);
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    if (mirror) {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(source, 0, 0, width, height);
  }
  return canvas.toDataURL('image/jpeg', 0.82);
}

export const CameraCapture: React.FC<CameraCaptureProps> = ({
  title,
  facingMode,
  value,
  onChange,
  labels,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [streamReady, setStreamReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const isIdMode = facingMode === 'environment';
  const maskId = isIdMode ? 'id-scan-margin-mask' : 'face-scan-margin-mask';

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setStreamReady(false);
    setModalOpen(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const handleOpenCamera = async () => {
    setCameraError(null);
    setModalOpen(true);
    setStreamReady(false);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Live camera unavailable on this browser. Please use Upload / Device Camera.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setStreamReady(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      });
    } catch {
      setCameraError('Camera permission denied or unavailable. Use Upload / Device Camera below.');
    }
  };

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video) return;
    const dataUrl = resizeImageToDataUrl(
      video,
      video.videoWidth || 640,
      video.videoHeight || 480,
      !isIdMode
    );
    onChange(dataUrl);
    stopStream();
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const dataUrl = resizeImageToDataUrl(img, img.naturalWidth, img.naturalHeight);
        onChange(dataUrl);
        stopStream();
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="bg-white border border-[#E6E2DA] rounded-2xl p-5 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-lg font-semibold text-[#1A1916]">{title}</h3>
        {value && (
          <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#16A34A]">
            <Check className="w-4 h-4" />
            {labels.photoCaptured}
          </span>
        )}
      </div>

      {value ? (
        <div className="relative rounded-xl overflow-hidden border border-[#E6E2DA] bg-[#F3F1EC] aspect-[4/3]">
          <img
            src={value}
            alt={title}
            className="w-full h-full object-cover"
            referrerPolicy="no-referrer"
          />
          <button
            type="button"
            onClick={() => {
              onChange(null);
              setCameraError(null);
            }}
            className="absolute bottom-3 right-3 min-h-[44px] px-4 py-2 rounded-xl bg-white/95 text-[#1A1916] border border-[#E6E2DA] font-medium text-sm flex items-center gap-2 shadow-sm hover:bg-white active:scale-[0.98] transition"
          >
            <RotateCcw className="w-4 h-4" />
            {labels.retakeBtn}
          </button>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-[#D6D1C7] bg-[#F8F7F4] aspect-[4/3] flex flex-col items-center justify-center p-5 text-center gap-3">
          <div className="w-14 h-14 rounded-2xl bg-white border border-[#E6E2DA] flex items-center justify-center text-[#14362B]">
            <Camera className="w-7 h-7" />
          </div>
          {cameraError && (
            <p className="text-xs text-[#D97706] max-w-xs">{cameraError}</p>
          )}
          <div className="flex flex-wrap items-center justify-center gap-2.5 w-full">
            <button
              type="button"
              onClick={handleOpenCamera}
              className="min-h-[48px] px-5 py-2.5 rounded-xl bg-[#14362B] text-white font-medium text-sm flex items-center gap-2 hover:bg-[#1B4739] active:scale-[0.98] transition whitespace-nowrap"
            >
              <Camera className="w-4 h-4" />
              {labels.openCamera}
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[48px] px-5 py-2.5 rounded-xl bg-white text-[#1A1916] border border-[#E6E2DA] font-medium text-sm flex items-center gap-2 hover:bg-[#F3F1EC] active:scale-[0.98] transition whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              {labels.uploadFallback}
            </button>
          </div>
        </div>
      )}

      {/* Pop-Up Live Scanning Modal with ID & Face Alignment Margin Guides */}
      <AnimatePresence>
        {modalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="bg-white border border-[#E6E2DA] rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col"
            >
              {/* Modal Header */}
              <div className="px-6 py-4 border-b border-[#E6E2DA] flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#14362B]/10 text-[#14362B] flex items-center justify-center shrink-0">
                    <ScanLine className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-lg font-bold text-[#1A1916] truncate">{title}</h3>
                    <p className="text-xs font-medium text-[#14362B]">{labels.scanningLabel}</p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={labels.cancelLabel}
                  onClick={stopStream}
                  className="w-11 h-11 rounded-xl border border-[#E6E2DA] text-[#4A4740] flex items-center justify-center hover:bg-[#F3F1EC] transition shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Camera Viewport with Margin Cutout & Alignment Guide */}
              <div className="relative bg-[#111312] aspect-[4/3] w-full overflow-hidden">
                {streamReady ? (
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className={`w-full h-full object-cover ${!isIdMode ? 'scale-x-[-1]' : ''}`}
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center gap-3 text-white/85">
                    <Camera className="w-10 h-10 text-white/60" />
                    <p className="text-sm max-w-sm">
                      {cameraError || 'Starting camera feed…'}
                    </p>
                  </div>
                )}

                {/* Darkened Outer Margin Overlay */}
                <svg
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  viewBox="0 0 800 600"
                  preserveAspectRatio="none"
                >
                  <defs>
                    <mask id={maskId}>
                      <rect x="0" y="0" width="800" height="600" fill="white" />
                      {isIdMode ? (
                        <rect x="104" y="114" width="592" height="372" rx="20" fill="black" />
                      ) : (
                        <ellipse cx="400" cy="276" rx="168" ry="214" fill="black" />
                      )}
                    </mask>
                  </defs>
                  <rect
                    x="0"
                    y="0"
                    width="800"
                    height="600"
                    fill="rgba(12, 16, 14, 0.58)"
                    mask={`url(#${maskId})`}
                  />

                  {isIdMode ? (
                    <rect
                      x="104"
                      y="114"
                      width="592"
                      height="372"
                      rx="20"
                      fill="none"
                      stroke="rgba(255,255,255,0.45)"
                      strokeWidth="2"
                      strokeDasharray="10 8"
                    />
                  ) : (
                    <>
                      <ellipse
                        cx="400"
                        cy="276"
                        rx="168"
                        ry="214"
                        fill="none"
                        stroke="rgba(255,255,255,0.9)"
                        strokeWidth="3"
                        strokeDasharray="12 8"
                      />
                      <ellipse
                        cx="400"
                        cy="276"
                        rx="184"
                        ry="230"
                        fill="none"
                        stroke="rgba(212,175,55,0.5)"
                        strokeWidth="1.5"
                      />
                      <path
                        d="M 230 572 C 258 498, 542 498, 570 572"
                        fill="none"
                        stroke="rgba(255,255,255,0.45)"
                        strokeWidth="2"
                        strokeDasharray="8 8"
                      />
                    </>
                  )}
                </svg>

                {/* Crisp Corner Brackets & Animated Scanning Beam */}
                {isIdMode ? (
                  <div className="pointer-events-none absolute left-[13%] right-[13%] top-[19%] bottom-[19%] rounded-[20px] overflow-hidden">
                    <span className="absolute top-0 left-0 w-8 h-8 border-t-4 border-l-4 border-[#EAB308] rounded-tl-xl" />
                    <span className="absolute top-0 right-0 w-8 h-8 border-t-4 border-r-4 border-[#EAB308] rounded-tr-xl" />
                    <span className="absolute bottom-0 left-0 w-8 h-8 border-b-4 border-l-4 border-[#EAB308] rounded-bl-xl" />
                    <span className="absolute bottom-0 right-0 w-8 h-8 border-b-4 border-r-4 border-[#EAB308] rounded-br-xl" />

                    <motion.div
                      animate={{ top: ['6%', '92%', '6%'] }}
                      transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
                      className="absolute inset-x-3 h-0.5 bg-gradient-to-r from-transparent via-[#4ADE80] to-transparent shadow-[0_0_12px_rgba(74,222,128,0.95)]"
                    />
                  </div>
                ) : (
                  <div className="pointer-events-none absolute left-[29%] right-[29%] top-[10.3%] bottom-[18.3%] overflow-hidden rounded-full">
                    <motion.div
                      animate={{ top: ['12%', '86%', '12%'] }}
                      transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
                      className="absolute inset-x-6 h-0.5 bg-gradient-to-r from-transparent via-[#4ADE80] to-transparent shadow-[0_0_12px_rgba(74,222,128,0.9)]"
                    />
                  </div>
                )}

                {/* Bottom Alignment Instruction Strip */}
                <div className="pointer-events-none absolute inset-x-4 bottom-3 flex justify-center">
                  <div className="bg-black/75 backdrop-blur-sm text-white text-xs sm:text-sm font-medium px-4 py-2 rounded-xl border border-white/15">
                    {isIdMode ? labels.idGuideHint : labels.faceGuideHint}
                  </div>
                </div>
              </div>

              {/* Modal Action Bar */}
              <div className="px-6 py-4 bg-[#F8F7F4] border-t border-[#E6E2DA] flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[48px] px-4 py-2.5 rounded-xl bg-white text-[#1A1916] border border-[#D6D1C7] font-medium text-sm flex items-center gap-2 hover:bg-[#EFECE4] transition"
                >
                  <Upload className="w-4 h-4" />
                  {labels.uploadFallback}
                </button>

                <div className="flex items-center gap-3 ml-auto">
                  <button
                    type="button"
                    onClick={stopStream}
                    className="min-h-[52px] px-5 py-3 rounded-xl bg-white text-[#4A4740] border border-[#D6D1C7] font-semibold text-sm hover:bg-[#EFECE4] transition"
                  >
                    {labels.cancelLabel}
                  </button>
                  <button
                    type="button"
                    disabled={!streamReady}
                    onClick={handleCaptureFrame}
                    className="min-h-[52px] px-7 py-3 rounded-xl bg-[#14362B] text-white font-semibold text-base flex items-center gap-2 shadow-sm hover:bg-[#1C493A] disabled:opacity-45 active:scale-[0.98] transition"
                  >
                    <Camera className="w-5 h-5" />
                    {labels.captureBtn}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture={facingMode}
        onChange={handleFileUpload}
        className="hidden"
      />
    </div>
  );
};
