import '../../styles/manage-rooms.css';
import { selectIsOwnerTier, useAppStore } from '../../lib/store';
import { CapturePhotoApproval } from '../curate/CapturePhotoApproval';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { capturePhotoIdentity, CapturePhotoImage, CapturePhotoThumbnail, useCapturePhotoFrame, useCapturePhotoUpload, useCapturePhotoUrl } from '../curate/CapturePhotoImage';
import { createPortal } from 'react-dom';
import * as Dialog from '@radix-ui/react-dialog';
import { useQueryClient } from '@tanstack/react-query';
import { capturePhotoApi } from '../../lib/capturePhotoApi';
import { Camera, Check, ChevronLeft, ChevronRight, Edit3, ImagePlus, Maximize2, Plus, RefreshCw, Sparkles, Trash2, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { api } from '../../lib/api';
import { labelScanNotes } from '../../lib/labelScanNotes';
import { compressImage } from '../../lib/imageCompressor';
import { SquareCropModal } from '../shared/SquareCropModal';
import { BottomSheet, SheetOption } from '../shared/BottomSheet';
import { Button } from '../shared/Button';
import { PHOTO_PLACES, PHOTO_PLACE_WORDS, photoInPlace, type PhotoPlace, type PhotoRoles } from '../../lib/photoPlaces';

export interface ExtractedTeaData {
  name?: string;
  chineseName?: string;
  type?: string;
  form?: string;
  year?: number;
  season?: string;
  region?: string;
  price?: number;
  grams?: number;
  extraNotes?: string;
}

interface PhotoCaptureProps {
  entryId: string;
  allowShopReview?: boolean;
  onExtracted: (data: ExtractedTeaData) => void;
  onPhotoTaken: (url: string) => void;
  onPhotoReplaced?: (oldUrl: string, newUrl: string) => void;
  photos?: string[];
  onRemovePhoto?: (index: number) => void;
  /** 'lg' renders the inline strip with larger thumbs + 44×44 action buttons,
   *  used by the teaware capture card where the top of the form needs breathing room. */
  size?: 'default' | 'lg';
  /** 'hero' renders the full-width square camera tile that leads the capture
   *  card: tap anywhere to open the camera before a photo exists; after a
   *  photo, it fills the tile with scan/add actions overlaid bottom-right. */
  variant?: 'strip' | 'hero' | 'viewer' | 'picker';
  /** 'viewer' only (the Library card's photo): the photo viewer opens on mount
   *  and this is called when it closes. Nothing else is drawn. */
  onViewerClose?: () => void;
  /** Strip variant only ('flow' form). When given, the Scan button is drawn
   *  into this element (a slot elsewhere in the form), the photo control
   *  becomes one full-width Photo button carrying the count, and the photos
   *  are drawn as thumbnails into `stripTarget`. One component instance, so the
   *  scanner, the file picker, the photo menu and the "Label read" tick stay
   *  shared. A target that is still `null` (mounting) draws nothing yet. */
  scanTarget?: HTMLElement | null;
  stripTarget?: HTMLElement | null;
  /** 'picker' only: the parent's own button calls this from its tap, so the
   *  phone's photo screen (library, camera or scan, several at once) opens at
   *  once. Only a line saying the photos are saving is drawn. */
  pickerRef?: React.MutableRefObject<(() => void) | null>;
  /** Strip variant, split only (the redesign's Source): the photos are drawn on
   *  the photo spot itself, each with its frame tap and corner X, then the
   *  camera to add another. Pass no `stripTarget`. */
  iconButton?: boolean;
  /** With `iconButton`: the photos drawn as named places, Label, Dry leaf and
   *  Cup, then the rest as Other with the camera (Adrian, 2026-12-15). An empty
   *  place is named in gold; tapping it adds that photo (Label scans it). The
   *  word under a photo moves it to another place. */
  places?: { roles: PhotoRoles | null | undefined; onPlace: (url: string, place: PhotoPlace | null) => void };
}

interface PendingPreview {
  localUrl: string;
  uploading: boolean;
  failed: boolean;
}

type ScanStep = 'camera' | 'scanning' | 'result' | 'denied';

/** Structured scan failures from the worker. The old callers swallowed every
 *  failure with .catch(() => null), so "no key", "provider down" and
 *  "unreadable label" all looked identical. Now each gets its own quiet
 *  state; an empty result on a leaf photo is NOT an error and stays silent. */
type ScanErrorCode = 'no_ai_provider' | 'provider_error' | 'extract_failed' | 'owner_required';

function classifyScanError(err: unknown): ScanErrorCode {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  if (msg.includes('no_ai_provider')) return 'no_ai_provider';
  if (msg.includes('extract_failed')) return 'extract_failed';
  if (msg.includes('owner_required') || msg.includes('for the shop owner')) return 'owner_required';
  // Anything else (provider_error, network, timeout) reads as the scanner
  // being unreachable right now.
  return 'provider_error';
}

const SCAN_ERROR_COPY: Record<ScanErrorCode, string> = {
  no_ai_provider: 'Scanner unavailable',
  provider_error: 'Scanner unavailable, try again shortly',
  extract_failed: "Couldn't read this label",
  owner_required: 'Scanning is for the shop owner',
};

function parseExtractResult(r: Record<string, any>): ExtractedTeaData {
  const data: ExtractedTeaData = {};
  if (r.name || r.givenName || r.given_name) data.name = r.name || r.givenName || r.given_name;
  if (r.chineseName || r.chinese_name) data.chineseName = r.chineseName || r.chinese_name;
  if (r.type || r.productType || r.product_type) data.type = r.type || r.productType || r.product_type;
  if (r.form) data.form = r.form;
  if (r.year) data.year = typeof r.year === 'number' ? r.year : parseInt(r.year, 10) || undefined;
  if (r.season) data.season = r.season;
  // Region first, falling back to country when no specific region is on the label.
  if (r.region || r.originRegion || r.origin_region || r.originCountry || r.origin_country)
    data.region = r.region || r.originRegion || r.origin_region || r.originCountry || r.origin_country;
  // Price: the worker/Gemini contract returns `costAmount`; earlier keys kept for compat.
  // Guard against 0: the model emits 0 when no price is visible, which must not auto-fill.
  const priceRaw = r.price ?? r.priceAmount ?? r.price_amount ?? r.costAmount ?? r.cost_amount;
  if (priceRaw !== undefined && priceRaw !== null && priceRaw !== '' && priceRaw !== 0) {
    data.price = typeof priceRaw === 'number' ? priceRaw : parseFloat(priceRaw) || undefined;
  }
  // Grams: the worker/Gemini contract returns `quantityPurchased` (always grams).
  const gramsRaw = r.grams ?? r.weight ?? r.quantityPurchased ?? r.quantity_purchased;
  if (gramsRaw !== undefined && gramsRaw !== null && gramsRaw !== '' && gramsRaw !== 0) {
    data.grams = typeof gramsRaw === 'number' ? gramsRaw : parseFloat(gramsRaw) || undefined;
  }
  const notes = labelScanNotes(r);
  if (notes) data.extraNotes = notes;
  return data;
}

export const PhotoCapture: React.FC<PhotoCaptureProps> = ({
  entryId,
  allowShopReview = false,
  onExtracted,
  onPhotoTaken,
  onPhotoReplaced,
  photos,
  onRemovePhoto,
  size = 'default',
  variant = 'strip',
  scanTarget,
  stripTarget,
  onViewerClose,
  pickerRef,
  iconButton = false,
  places,
}) => {
  const canScan = useAppStore(selectIsOwnerTier);
  const split = scanTarget !== undefined;
  // The viewer carries its own controls (add a photo; edit and delete where the
  // form can remove one) in the 'flow' form and in the Library's viewer.
  const viewerOnly = variant === 'viewer';
  // The place a photo being added goes to (a tapped empty place, or Label for a scan).
  const pendingPlaceRef = useRef<PhotoPlace | null>(null);
  const [movingUrl, setMovingUrl] = useState<string | null>(null);
  const photoTaken = (url: string) => {
    onPhotoTaken(url);
    const place = pendingPlaceRef.current;
    if (place && places) { pendingPlaceRef.current = null; places.onPlace(url, place); }
  };
  const viewerTools = split || viewerOnly;
  const uploadPhoto = useCapturePhotoUpload(entryId);
  const isLg = size === 'lg';
  // Uniform tiles so thumbnails and the scan / camera actions read as one tidy
  // horizontal row (44×44 meets the WCAG 2.5.5 tap floor without extra padding).
  const thumbCls = isLg ? 'w-[60px] h-[60px]' : 'w-11 h-11';
  const btnCls = 'curate-compact-target px-0.5';
  const btnIcon = isLg ? 18 : 16;
  const btnGap = 'gap-1.5';
  const stripGap = 'gap-2';
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scanFileInputRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);

  const [chooseScanSource, setChooseScanSource] = useState(false);
  const [pendingPreviews, setPendingPreviews] = useState<PendingPreview[]>([]);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [viewOriginal, setViewOriginal] = useState(false);
  const [reviewPhoto, setReviewPhoto] = useState<string | null>(null);
  const photoScope = useAppStore(state => `${state.activeAccountId}:${state.activeUserId}`);
  const lightboxRef = useRef<HTMLDivElement>(null);
  const lightboxCloseRef = useRef<HTMLButtonElement>(null);
  const lightboxTriggerRef = useRef<HTMLButtonElement>(null);
  // Index of the photo whose action menu (Enlarge / Edit / Delete) is open.
  // Mutually exclusive across photos so only one menu shows at a time.
  const [menuPhotoIndex, setMenuPhotoIndex] = useState<number | null>(null);
  // URL of the photo currently open in the SquareCropModal, when set, the
  // editor swaps the user's crop back via the private upload + onPhotoReplaced.
  const [editingPhotoUrl, setEditingPhotoUrl] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [justExtracted, setJustExtracted] = useState(false);

  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanStep, setScanStep] = useState<ScanStep>('camera');
  const [capturedDataUrl, setCapturedDataUrl] = useState<string | null>(null);
  const [capturedImageUrl, setCapturedImageUrl] = useState<string | null>(null);
  const [extractedPreview, setExtractedPreview] = useState<ExtractedTeaData | null>(null);

  // Quiet scan-failure state, surfaced under the photo area. Cleared when a
  // new scan starts. lastScanFile lets extract_failed offer a Retry without
  // re-taking the photo. Never blocks capture; the form stays usable.
  const [scanError, setScanError] = useState<ScanErrorCode | null>(null);
  const [lastScanFile, setLastScanFile] = useState<File | null>(null);
  const [retryingScan, setRetryingScan] = useState(false);

  const closeLightbox = useCallback(() => {
    setLightboxIndex(null);
    onViewerClose?.();
    window.requestAnimationFrame(() => lightboxTriggerRef.current?.focus());
  }, [onViewerClose]);

  const lightboxOpen = lightboxIndex !== null;
  useEffect(() => {
    if (!lightboxOpen) return;
    const root = document.getElementById('root');
    const wasInert = root?.inert ?? false;
    const previousOverflow = document.body.style.overflow;
    if (root) root.inert = true;
    document.body.style.overflow = 'hidden';
    window.requestAnimationFrame(() => lightboxCloseRef.current?.focus());
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeLightbox();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = Array.from(lightboxRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
      ) ?? []).filter((element) => element.offsetParent !== null);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (root) root.inert = wasInert;
      document.body.style.overflow = previousOverflow;
    };
  }, [closeLightbox, lightboxOpen]);

  const runExtract = useCallback(
    async (file: File): Promise<{ data: ExtractedTeaData | null; error: ScanErrorCode | null }> => {
      // Reading a label spends the shop's tokens: the owner tier only.
      if (!canScan) return { data: null, error: null };
      try {
        const result = await api.extractFromImage(file, { skipUpload: true });
        return { data: result ? parseExtractResult(result as Record<string, any>) : null, error: null };
      } catch (err) {
        return { data: null, error: classifyScanError(err) };
      }
    },
    [canScan]
  );

  const handleRetryScan = useCallback(async () => {
    if (!lastScanFile || retryingScan) return;
    setRetryingScan(true);
    const { data, error } = await runExtract(lastScanFile);
    setRetryingScan(false);
    setScanError(error);
    if (!error && data && Object.keys(data).length > 0) {
      onExtracted(data);
      setJustExtracted(true);
    }
  }, [lastScanFile, retryingScan, runExtract, onExtracted]);

  const validPhotos = (photos ?? []).filter(Boolean);
  const allPhotos = [
    ...validPhotos,
    ...pendingPreviews.filter((p) => !p.failed).map((p) => p.localUrl),
  ];
  const selectedPhoto = lightboxIndex === null ? undefined : allPhotos[lightboxIndex];
  const selectedPhotoUrl = useCapturePhotoUrl(selectedPhoto, false, viewOriginal);
  const editingPhotoSource = useCapturePhotoUrl(editingPhotoUrl, false, true);
  const editingFrame = useCapturePhotoFrame(editingPhotoUrl);
  const queryClient = useQueryClient();
  const frameReady = !capturePhotoIdentity(editingPhotoUrl) || editingFrame.isSuccess;
  const closeFrame = () => { if (!savingEdit) { setEditingPhotoUrl(null); if (viewerOnly) onViewerClose?.(); } };
  // An editable Library photo opens the same reversible square frame as Source.
  useEffect(() => {
    if (!viewerOnly) return;
    if (onPhotoReplaced && photos?.[0]) setEditingPhotoUrl(photos[0]); else setLightboxIndex(0);
  }, [viewerOnly]);
  const photoTotal = allPhotos.length;
  const shownTotal = useRef(photoTotal);
  useEffect(() => {
    if (photoTotal > shownTotal.current) setLightboxIndex((i) => (i === null ? i : photoTotal - 1));
    shownTotal.current = photoTotal;
  }, [photoTotal]);
  // The viewer makes the page inert; lift that for the moment the file picker opens.
  const pickFromViewer = () => {
    const root = document.getElementById('root');
    if (root) root.inert = false;
    fileInputRef.current?.click();
    if (root) root.inert = true;
  };

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => () => stopStream(), [stopStream]);

  useEffect(() => {
    return () => { pendingPreviews.forEach((p) => URL.revokeObjectURL(p.localUrl)); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!justExtracted) return;
    const t = setTimeout(() => setJustExtracted(false), 1500);
    return () => clearTimeout(t);
  }, [justExtracted]);

  useEffect(() => {
    if (lightboxIndex === null) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setLightboxIndex(null); if (viewerOnly) onViewerClose?.(); }
      if (e.key === 'ArrowRight') setLightboxIndex((i) => i !== null ? Math.min(i + 1, allPhotos.length - 1) : null);
      if (e.key === 'ArrowLeft') setLightboxIndex((i) => i !== null ? Math.max(i - 1, 0) : null);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [lightboxIndex, allPhotos.length]);

  // Start camera on the given video element
  const startCamera = useCallback(async (el: HTMLVideoElement) => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setScanStep('denied');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      el.srcObject = stream;
      await el.play();
    } catch {
      setScanStep('denied');
    }
  }, []);

  // Ref callback, fires the instant the <video> element mounts into the portal DOM
  const videoRefCallback = useCallback((el: HTMLVideoElement | null) => {
    videoElRef.current = el;
    if (el) startCamera(el);
  }, [startCamera]);

  const openScanner = () => {
    setCapturedDataUrl(null);
    setCapturedImageUrl(null);
    setExtractedPreview(null);
    setScanError(null);
    setScanStep('camera');
    setScannerOpen(true);
  };

  const closeScanner = () => {
    stopStream();
    setScannerOpen(false);
  };

  const handleCapture = async () => {
    const el = videoElRef.current;
    if (!el) return;

    const canvas = document.createElement('canvas');
    canvas.width = el.videoWidth || 1280;
    canvas.height = el.videoHeight || 720;
    canvas.getContext('2d')?.drawImage(el, 0, 0);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    setCapturedDataUrl(dataUrl);
    setScanStep('scanning');
    stopStream();

    canvas.toBlob(async (blob) => {
      if (!blob) { setScanStep('result'); return; }
      const file = new File([blob], 'capture.jpg', { type: 'image/jpeg' });
      setScanError(null);
      setLastScanFile(file);

      const [imageUrl, extract] = await Promise.all([
        uploadPhoto(file).catch(() => null),
        // uploadImage already stores the photo, so skip the extract
        // endpoint's own R2 write; each scan stores one object, not two.
        runExtract(file),
      ]);

      if (imageUrl) setCapturedImageUrl(imageUrl);
      if (extract.data) setExtractedPreview(extract.data);
      setScanError(extract.error);
      setScanStep('result');
    }, 'image/jpeg', 0.9);
  };

  const handleRetake = () => {
    setCapturedDataUrl(null);
    setCapturedImageUrl(null);
    setExtractedPreview(null);
    setScanStep('camera');
    // videoRefCallback will re-fire if the <video> element remounts;
    // if it stays in the DOM (just un-hidden), restart camera manually
    if (videoElRef.current) startCamera(videoElRef.current);
  };

  // Upload failed at scan time but we still hold the frame as a data URL, so
  // re-upload in the background and attach the photo when it lands. Previously
  // "Apply to form" filled the fields and silently dropped the photo whenever
  // the upload leg lost the race against a flaky connection.
  const retryUploadFromDataUrl = (dataUrl: string) => {
    void (async () => {
      try {
        const blob = await (await fetch(dataUrl)).blob();
        const file = new File([blob], 'capture.jpg', { type: 'image/jpeg' });
        const url = await uploadPhoto(file);
        if (url) photoTaken(url);
      } catch { /* connection still down, fields are applied, photo lost this round */ }
    })();
  };

  const handleApply = () => {
    if (capturedImageUrl) photoTaken(capturedImageUrl);
    else if (capturedDataUrl) retryUploadFromDataUrl(capturedDataUrl);
    if (extractedPreview) onExtracted(extractedPreview);
    closeScanner();
    setJustExtracted(true);
  };

  // Keep the photo even when the label couldn't be read (or was read wrong).
  // The frame already uploaded as `capturedImageUrl`, so a source photo of the
  // bag + leaves is a complete-enough capture on its own, no name required.
  const handleUsePhotoOnly = () => {
    if (capturedImageUrl) {
      photoTaken(capturedImageUrl);
      setJustExtracted(true);
    } else if (capturedDataUrl) {
      retryUploadFromDataUrl(capturedDataUrl);
      setJustExtracted(true);
    }
    closeScanner();
  };

  // Several photos may be picked at once; only the first is read as a label.
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>, scanLabel = !split) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    await Promise.all(files.map((file, index) => addPickedFile(file, scanLabel && index === 0)));
  };

  const addPickedFile = async (file: File, scanLabel: boolean) => {

    const localUrl = URL.createObjectURL(file);
    setPendingPreviews((prev) => [...prev, { localUrl, uploading: true, failed: false }]);

    try {
      // Initial capture stays large, 1600px / quality 0.7, so the in-app
      // editor has plenty of pixels to work with for crop, rotation and
      // future adjustments. Explicit edits also keep a 1600px square for
      // later product use; an upload never silently crops a label.
      const compressed = await compressImage(file, 1600, 0.7);
      const compressedFile = new File([compressed], 'photo.jpg', { type: 'image/jpeg' });
      const imageUrl = await uploadPhoto(compressedFile).catch(() => null);

      if (imageUrl) {
        photoTaken(imageUrl);
        if (onPhotoReplaced) onPhotoReplaced(localUrl, imageUrl);
        setPendingPreviews((prev) => prev.filter((p) => p.localUrl !== localUrl));
        URL.revokeObjectURL(localUrl);

        // In the Source flow only an explicit Scan label request reads a label.
        if (!scanLabel) return;
        setScanError(null);
        setLastScanFile(compressedFile);
        setRetryingScan(true);
        void runExtract(compressedFile).then(({ data, error }) => {
          setRetryingScan(false);
          setScanError(error);
          if (!error && data && Object.keys(data).length > 0) {
            onExtracted(data);
            setJustExtracted(true);
          }
        });
      } else {
        // Upload failed, never persist a blob: URL into the entry (it dies on
        // refresh and syncs a broken link). Surface a retry/dismiss instead.
        markPreviewFailed(localUrl);
      }
    } catch {
      markPreviewFailed(localUrl);
    }
  };

  // Flip a pending preview into its failed state so the user can dismiss or
  // re-pick. The failed thumbnail UI (X overlay) is rendered below.
  const markPreviewFailed = (localUrl: string) => {
    setPendingPreviews((prev) =>
      prev.map((p) => (p.localUrl === localUrl ? { ...p, uploading: false, failed: true } : p))
    );
  };

  // ── Scanner modal ──────────────────────────────────────────────────────────
  // A takeover, not a modal: the phone's bottom bar is z-nav (75), above
  // z-modal (40), so it used to draw over the shutter. A tap on the shutter
  // then landed on the bar's home word and opened Today instead of reading
  // the label (Adrian, 2026-11-23).
  const scannerModal = scannerOpen ? createPortal(
    <div className="fixed inset-0 z-takeover flex flex-col bg-black" data-testid="label-scanner">

      {/* Header */}
      <div className="flex items-center justify-between px-4 pt-4 pb-3 shrink-0">
        <div className="flex items-center gap-2">
          <Sparkles size={14} className="text-tea-gold/80" />
          <span className="text-ui-12 uppercase tracking-[0.14em] text-tea-gold/80 font-medium">
            {scanStep === 'camera'   && 'Point at label'}
            {scanStep === 'scanning' && 'Reading label…'}
            {scanStep === 'result'   && (extractedPreview ? 'Found this' : 'Nothing found')}
            {scanStep === 'denied'   && 'Camera unavailable'}
          </span>
        </div>
        <button
          type="button"
          onClick={closeScanner}
          className="tap-target flex h-11 w-11 items-center justify-center rounded-full bg-tea-text/10 text-tea-text hover:bg-tea-text/20 transition-colors"
          aria-label="Close label scanner"
        >
          <X size={16} />
        </button>
      </div>

      {/* Camera / captured frame area */}
      <div className="relative flex-1 min-h-0 overflow-hidden bg-black">

        {/* Live video, ref callback starts camera when this element mounts */}
        {scanStep === 'camera' && (
          <video
            ref={videoRefCallback}
            muted
            playsInline
            autoPlay
            className="w-full h-full object-cover"
          />
        )}

        {/* Frozen captured frame during scan + result */}
        {capturedDataUrl && scanStep !== 'camera' && (
          <img
            src={capturedDataUrl}
            alt="Captured"
            className="w-full h-full object-cover"
          />
        )}

        {/* Scan-line animation */}
        {scanStep === 'scanning' && (
          <>
            <div className="absolute inset-0 bg-tea-gold/8 pointer-events-none" />
            <motion.div
              className="absolute left-0 right-0 h-[2px] pointer-events-none"
              style={{
                background: 'linear-gradient(90deg, transparent 0%, var(--tea-gold) 50%, transparent 100%)',
                boxShadow: '0 0 12px 3px rgba(184,146,78,0.5)',
              }}
              animate={{ top: ['0%', '100%'] }}
              transition={{ duration: 1.1, repeat: Infinity, ease: 'linear' }}
            />
          </>
        )}

        {/* Viewfinder corners */}
        {scanStep === 'camera' && (
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
            <div className="relative w-[70%] aspect-[4/3]">
              {(['top-0 left-0', 'top-0 right-0', 'bottom-0 right-0', 'bottom-0 left-0'] as const).map((corner, i) => (
                <span
                  key={corner}
                  className={`absolute w-8 h-8 ${corner}`}
                  style={{
                    borderColor: 'var(--tea-gold)',
                    borderTopWidth: i === 0 || i === 1 ? 2 : 0,
                    borderBottomWidth: i === 2 || i === 3 ? 2 : 0,
                    borderLeftWidth: i === 0 || i === 3 ? 2 : 0,
                    borderRightWidth: i === 1 || i === 2 ? 2 : 0,
                  }}
                />
              ))}
              <p className="absolute -bottom-6 left-0 right-0 text-center text-ui-12 text-tea-text/50">
                Align the tea label within the frame
              </p>
            </div>
          </div>
        )}

        {/* Denied state */}
        {scanStep === 'denied' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-8 text-center">
            <p className="text-tea-text/80 text-ui-16 font-medium">Camera access denied</p>
            <p className="text-tea-text/50 text-ui-12 leading-relaxed">
              Allow camera access in your browser's address bar or site settings, then try again.
            </p>
            <button
              type="button"
              onClick={closeScanner}
              className="tap-target mt-2 min-h-tap px-4 py-2 rounded-xl border border-tea-border text-tea-text/70 text-ui-12 hover:bg-tea-text/10 transition-colors"
            >
              Close
            </button>
          </div>
        )}
      </div>

      {/* Result sheet, slides up */}
      <AnimatePresence>
        {scanStep === 'result' && extractedPreview && (
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            className="shrink-0 bg-tea-surface rounded-t-xl px-4 pt-4 pb-6"
          >
            <div className="w-8 h-1 rounded-full bg-tea-border mx-auto mb-4" />
            <div className="space-y-1 mb-4">
              {extractedPreview.name && (
                <p className="text-ui-16 text-tea-text font-serif leading-snug">{extractedPreview.name}</p>
              )}
              {extractedPreview.chineseName && (
                <p className="text-ui-16 text-tea-text-sec font-chinese">{extractedPreview.chineseName}</p>
              )}
              {(extractedPreview.type || extractedPreview.year || extractedPreview.season || extractedPreview.region) && (
                <p className="text-ui-12 text-tea-text-dim">
                  {[extractedPreview.type, extractedPreview.year, extractedPreview.season, extractedPreview.region].filter(Boolean).join(' · ')}
                </p>
              )}
              {(extractedPreview.price != null || extractedPreview.grams != null) && (
                <p className="text-ui-12 text-tea-text-dim tabular-nums">
                  {[
                    extractedPreview.price != null && `NT$${extractedPreview.price}`,
                    extractedPreview.grams != null && `${extractedPreview.grams}g`,
                  ].filter(Boolean).join(' · ')}
                </p>
              )}
              {extractedPreview.extraNotes && (
                <p className="text-ui-12 text-tea-text-dim leading-relaxed line-clamp-2 pt-0.5">{extractedPreview.extraNotes}</p>
              )}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleRetake}
                className="tap-target flex min-h-tap items-center justify-center gap-1.5 flex-1 py-3 rounded-xl border border-tea-border text-tea-text-sec text-ui-12 font-medium hover:bg-tea-elevated transition-colors"
              >
                <RefreshCw size={13} />
                Retake
              </button>
              <button
                type="button"
                onClick={handleApply}
                className="btn-primary btn-primary-lg tap-target flex-[2]"
              >
                Apply to form
              </button>
            </div>
            {/* Escape hatch, wrong read shouldn't force a retake. Keep the
                photo, drop the extracted fields. */}
            {capturedImageUrl && (
              <button
                type="button"
                onClick={handleUsePhotoOnly}
                className="tap-target mt-2 min-h-tap w-full text-center text-ui-12 text-tea-text-dim hover:text-tea-text-sec transition-colors"
              >
                Keep photo only
              </button>
            )}
          </motion.div>
        )}

        {scanStep === 'result' && !extractedPreview && (
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            className="shrink-0 bg-tea-surface rounded-t-xl px-4 pt-4 pb-6 text-center space-y-3"
          >
            <div className="w-8 h-1 rounded-full bg-tea-border mx-auto mb-2" />
            <p className="text-ui-16 text-tea-text-sec">
              {scanError && scanError !== 'extract_failed'
                ? SCAN_ERROR_COPY[scanError]
                : "Couldn't read the label."}
            </p>
            <p className="text-ui-12 text-tea-text-dim">
              {capturedImageUrl
                ? 'No problem, the photo is saved. Keep it as-is, or retake for a cleaner read.'
                : capturedDataUrl
                  ? "The photo hasn't reached the server yet. You can still keep it; it uploads in the background."
                  : 'Try moving closer, better lighting, or a flatter angle.'}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleRetake}
                className="tap-target flex min-h-tap items-center justify-center gap-1.5 flex-1 py-3 rounded-xl border border-tea-border text-tea-text-sec text-ui-12 font-medium hover:bg-tea-elevated transition-colors"
              >
                <RefreshCw size={13} />
                {capturedImageUrl ? 'Retake' : 'Try again'}
              </button>
              {/* Uploaded, or still local with a background retry, either way
                  a photo-only capture can stand. */}
              {(capturedImageUrl || capturedDataUrl) && (
                <button
                  type="button"
                  onClick={handleUsePhotoOnly}
                  className="btn-primary btn-primary-lg tap-target flex-[2]"
                >
                  Use this photo
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Shutter button */}
      {scanStep === 'camera' && (
        <div className="shrink-0 flex items-center justify-center py-8">
          <button
            type="button"
            onClick={handleCapture}
            className="w-16 h-16 rounded-full border-4 border-tea-border bg-tea-text/20 hover:bg-tea-text/30 active:scale-95 transition-all flex items-center justify-center"
            aria-label="Capture"
          >
            <div className="w-10 h-10 rounded-full bg-tea-text/90" />
          </button>
        </div>
      )}
    </div>,
    document.body
  ) : null;

  // ── Lightbox ───────────────────────────────────────────────────────────────
  const lightbox = lightboxIndex !== null && allPhotos[lightboxIndex]
    ? <Dialog.Root open onOpenChange={open => { if (!open) closeLightbox(); }}><Dialog.Portal><Dialog.Content asChild aria-describedby={undefined} onOpenAutoFocus={event => event.preventDefault()}>
        <motion.div
          ref={lightboxRef}
          key="lightbox"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="fixed inset-0 z-popover flex items-center justify-center"
          style={{ background: 'rgba(0,0,0,0.88)' }}
          onClick={closeLightbox}
          role="dialog"
          aria-modal="true"
          aria-label="Photo viewer"
          data-photo-viewer
        >
          <Dialog.Title className="sr-only">Photo viewer</Dialog.Title>
          <button
            ref={lightboxCloseRef}
            type="button"
            onClick={closeLightbox}
            className="tap-target absolute top-4 right-4 flex h-11 w-11 items-center justify-center rounded-full bg-tea-text/10 text-tea-text hover:bg-tea-text/20 transition-colors"
            aria-label="Close photo viewer"
          >
            <X size={18} />
          </button>
          {viewerTools && (
            <div className="absolute left-4 top-4 flex flex-wrap gap-2" onClick={(e) => e.stopPropagation()} data-testid="photo-viewer-tools">
              <Button type="button" variant="secondary" size="sm" icon={<Plus size={16} />} aria-label="Add another photo" onClick={pickFromViewer}>Add</Button>
              {onRemovePhoto && validPhotos.includes(allPhotos[lightboxIndex]) && (
                <>
                  <Button type="button" variant="secondary" size="sm" icon={<Edit3 size={15} />} aria-label="Edit photo"
                    onClick={() => { const url = allPhotos[lightboxIndex]; closeLightbox(); setEditingPhotoUrl(url); }} />
                  <Button type="button" variant="secondary" size="sm" icon={<Trash2 size={15} />} aria-label="Delete photo"
                    onClick={() => {
                      const url = allPhotos[lightboxIndex];
                      if (photos) onRemovePhoto(photos.indexOf(url));
                      if (allPhotos.length <= 1) closeLightbox(); else setLightboxIndex(Math.max(0, lightboxIndex - 1));
                    }} />
                </>
              )}
            </div>
          )}
          {lightboxIndex > 0 && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setLightboxIndex(lightboxIndex - 1); }}
              className="tap-target absolute left-4 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-tea-text/10 text-tea-text hover:bg-tea-text/20 transition-colors"
              aria-label="Previous photo"
            >
              <ChevronLeft size={20} />
            </button>
          )}
          <motion.div
            key={lightboxIndex}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.15 }}
          >
            <CapturePhotoImage
              src={selectedPhotoUrl}
              alt={`Photo ${lightboxIndex + 1}`}
              className={reviewPhoto === selectedPhoto ? 'hidden' : "max-w-[92vw] max-h-[88vh] rounded-xl object-contain shadow-2xl"}
              onClick={(e) => e.stopPropagation()}
            />
          </motion.div>
          {allowShopReview && selectedPhoto && <CapturePhotoApproval key={`${photoScope}:${selectedPhoto}`} src={selectedPhoto} imageUrl={selectedPhotoUrl} onReviewPhoto={setReviewPhoto} />}
          {lightboxIndex < allPhotos.length - 1 && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setLightboxIndex(lightboxIndex + 1); }}
              className="tap-target absolute right-4 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-tea-text/10 text-tea-text hover:bg-tea-text/20 transition-colors"
              aria-label="Next photo"
            >
              <ChevronRight size={20} />
            </button>
          )}
          {allPhotos.length > 1 && (
            <div className={`absolute ${allowShopReview ? 'top-16' : viewerTools ? 'bottom-nav-gap' : 'bottom-4'} flex max-w-[90vw] flex-wrap justify-center`}>
              {allPhotos.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={(e) => { e.stopPropagation(); setLightboxIndex(i); }}
                  className="tap-target flex h-11 w-11 items-center justify-center rounded-full"
                  aria-label={`View photo ${i + 1}`}
                  aria-current={i === lightboxIndex ? 'true' : undefined}
                >
                  <span className={`h-1.5 w-1.5 rounded-full transition-colors ${i === lightboxIndex ? 'bg-tea-text' : 'bg-tea-text/30'}`} />
                </button>
              ))}
            </div>
          )}
        </motion.div>
      </Dialog.Content></Dialog.Portal></Dialog.Root>
    : null;

  // ── Quiet scan-failure line ─────────────────────────────────────────────
  // Rendered under the photo area in both variants. Three distinct states:
  // scanner unavailable (no provider), scanner unreachable (provider error),
  // and unreadable label (with Retry). An empty read stays silent.
  const scanFeedback = retryingScan ? (
    <span role="status" className="text-ui-12 text-tea-text-sec">Reading label…</span>
  ) : scanError ? (
    <div className="flex items-center gap-2 pt-1.5" role="status">
      <span className="text-ui-12 text-tea-text-dim italic">{split && scanError !== 'extract_failed' ? 'Label scan unavailable' : SCAN_ERROR_COPY[scanError]}</span>
      {scanError === 'extract_failed' && lastScanFile && (
        <button
          type="button"
          onClick={handleRetryScan}
          className="tap-target min-h-tap text-ui-12 text-tea-text-sec underline decoration-dashed underline-offset-2 transition-colors hover:text-tea-text"
        >
          Retry
        </button>
      )}
    </div>
  ) : null;

  // ── Hero tile pieces ──────────────────────────────────────────────────────
  // The newest upload-in-flight owns the tile while it lands; otherwise the
  // most recent stored photo does. Earlier shots drop to a thumb row below.
  const heroPending = pendingPreviews.filter((p) => !p.failed).slice(-1)[0] ?? null;
  const heroValidUrl = !heroPending && validPhotos.length > 0 ? validPhotos[validPhotos.length - 1] : null;
  const heroExtraCount =
    validPhotos.length + pendingPreviews.length - (heroPending || heroValidUrl ? 1 : 0);

  // Photo thumbnails, each opening the photo menu (view, edit, delete), with
  // uploads in flight beside them. The hero leaves out the photo it shows big.
  const renderThumbs = (skipUrl: string | null, skipPending: PendingPreview | null,
    only?: { photo: (url: string) => boolean; caption: (url: string) => React.ReactNode; noPending?: boolean }) => (
    <>
          {validPhotos.map((url, i) =>
            url === skipUrl || (only && !only.photo(url)) ? null : (
              <div key={url} className={`relative shrink-0${only ? ' capture-photo-place' : ''}`}>
                <button
                  type="button"
                  onClick={(event) => {
                    lightboxTriggerRef.current = event.currentTarget;
                    if (onPhotoReplaced) setEditingPhotoUrl(url); else setLightboxIndex(i);
                  }}
                  className="relative block rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/60"
                  aria-haspopup="dialog"
                  aria-label={onPhotoReplaced ? `Frame photo ${i + 1}` : `View photo ${i + 1}`}
                  title={onPhotoReplaced ? 'Adjust photo framing' : 'View photo'}
                >
                  <CapturePhotoThumbnail src={url} alt={`Photo ${i + 1}`} />
                </button>
                {onRemovePhoto && photos && (
                  <button
                    type="button"
                    className="btn-icon tap-target capture-photo-remove"
                    aria-label={`Delete photo ${i + 1}`}
                    title="Delete photo"
                    onClick={() => onRemovePhoto(photos.indexOf(url))}
                  ><X aria-hidden /></button>
                )}
                {only?.caption(url)}
              </div>
            )
          )}
          {pendingPreviews.map((preview, i) =>
            preview === skipPending || only?.noPending ? null : (
              <div key={preview.localUrl} className="relative shrink-0">
                <img
                  src={preview.localUrl}
                  alt={`Uploading ${i + 1}`}
                  className={`capture-photo-thumbnail capture-photo-thumbnail-pending ${preview.uploading ? 'opacity-60' : 'opacity-40'}`}
                />
                {preview.uploading && (
                  <div className="absolute inset-0 flex items-center justify-center rounded-md">
                    <div className="w-4 h-4 border border-tea-border border-t-transparent rounded-full animate-spin" />
                  </div>
                )}
                {preview.failed && (
                  <button
                    type="button"
                    onClick={() => setPendingPreviews((prev) => prev.filter((p) => p.localUrl !== preview.localUrl))}
                    className="absolute inset-0 flex items-center justify-center rounded-md text-tea-error"
                    aria-label="Upload failed"
                  >
                    <X size={10} />
                  </button>
                )}
              </div>
            )
          )}
    </>
  );

  const heroArea = (
    <div className="w-full">
      <div className="relative w-full aspect-square overflow-hidden rounded-xl bg-tea-elevated">
        {heroPending ? (
          <>
            <img
              src={heroPending.localUrl}
              alt="Uploading photo"
              className={`h-full w-full object-cover ${heroPending.uploading ? 'opacity-60' : 'opacity-40'}`}
            />
            {heroPending.uploading && (
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="h-5 w-5 animate-spin rounded-full border border-tea-border border-t-transparent" />
              </div>
            )}
            {heroPending.failed && (
              <button
                type="button"
                onClick={() =>
                  setPendingPreviews((prev) => prev.filter((p) => p.localUrl !== heroPending.localUrl))
                }
                className="absolute inset-0 flex items-center justify-center text-tea-error"
                aria-label="Upload failed, tap to dismiss"
              >
                <X size={20} />
              </button>
            )}
          </>
        ) : heroValidUrl ? (
          <button
            type="button"
            onClick={(event) => {
              lightboxTriggerRef.current = event.currentTarget;
              if (onPhotoReplaced) setEditingPhotoUrl(heroValidUrl); else setMenuPhotoIndex(validPhotos.length - 1);
            }}
            className="block h-full w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/60"
            aria-haspopup="dialog"
            aria-label={onPhotoReplaced ? `Frame photo ${validPhotos.length}` : 'Photo actions'}
            title={onPhotoReplaced ? 'Adjust photo framing' : 'Photo actions'}
          >
            <CapturePhotoImage
              src={heroValidUrl}
              alt="Capture photo"
              className="pointer-events-none h-full w-full object-cover"
            />
          </button>
        ) : (
          <button
            type="button"
            onClick={split ? () => setChooseScanSource(true) : openScanner}
            disabled={retryingScan}
            className="flex h-full w-full flex-col items-center justify-center gap-2 text-tea-text-sec transition-colors hover:text-tea-text focus:outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/60"
            aria-label="Open camera"
          >
            <Camera size={30} strokeWidth={1.25} className="text-tea-gold" />
            <span className="text-ui-11 uppercase tracking-[0.16em]">Photo</span>
          </button>
        )}

        {/* Overlay actions, bottom-right of the tile. Before a photo only the
            camera-roll glyph shows (the tile itself is the camera); after a
            photo the scan action joins it for retake/rescan. */}
        <div className="absolute bottom-2.5 right-2.5 flex gap-2">
          {(heroValidUrl || heroPending) && (
            <button
              type="button"
              onClick={openScanner}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-tea-bg/70 text-tea-gold backdrop-blur-sm transition-colors hover:bg-tea-bg/90"
              aria-label="Scan label"
              title="Scan label"
            >
              {justExtracted ? <Check size={18} /> : <Sparkles size={18} strokeWidth={1.5} />}
            </button>
          )}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-tea-bg/70 text-tea-text-sec backdrop-blur-sm transition-colors hover:bg-tea-bg/90 hover:text-tea-text"
            aria-label="Add from camera roll"
            title="Add from camera roll"
          >
            <ImagePlus size={18} strokeWidth={1.5} />
          </button>
        </div>

        {allPhotos.length > 1 && (
          <span className="absolute right-2.5 top-2.5 rounded-full bg-tea-bg/70 px-2 py-0.5 text-ui-10 tabular-nums text-tea-text-sec backdrop-blur-sm">
            {allPhotos.length} photos
          </span>
        )}
      </div>

      {/* Earlier shots + uploads in flight, as small thumbs under the hero. */}
      {(heroExtraCount > 0 || (heroValidUrl && onRemovePhoto)) && (
        <div className="mt-2 flex flex-wrap gap-2">
          {heroValidUrl && onRemovePhoto && photos && <Button type="button" variant="ghost" className="btn-sm" aria-label={`Delete photo ${validPhotos.length}`} onClick={() => onRemovePhoto(photos.indexOf(heroValidUrl))}>Delete</Button>}
          {renderThumbs(heroValidUrl, heroPending)}
        </div>
      )}

      {scanFeedback}
    </div>
  );

  // Sparkles = AI label scanner. Quiet at rest (gold-scarcity):
  // gold only lights up on the just-scanned success tick.
  const scanButton = (
          <button
            type="button"
            onClick={split ? () => { pendingPlaceRef.current = places && !photoInPlace(places.roles, validPhotos, 'label') ? 'label' : null; setChooseScanSource(true); } : openScanner}
            disabled={retryingScan}
            className={`${btnCls} curate-action shrink-0`}
            aria-label="Scan label"
            title="Scan label"
            data-curate-action
            data-curate-compact-target
          >
            <span
              className={`curate-compact-chrome border transition-colors ${
                justExtracted
                  ? 'border-tea-gold bg-tea-accent-sub text-tea-gold'
                  : 'border-tea-border text-tea-text-sec hover:text-tea-text'
              }`}
              data-curate-compact-chrome
            >
              {justExtracted ? <Check size={btnIcon} /> : <Sparkles size={btnIcon} strokeWidth={1.5} />}
              <span className={split ? 'sr-only' : undefined}>{justExtracted ? 'Label read' : 'Scan'}</span>
            </span>
          </button>
  );

  // "Add photo". In split mode ('flow') it is the one full-width Photo button,
  // carrying the count once photos exist.
  const photoCount = validPhotos.length + pendingPreviews.filter((p) => !p.failed).length;
  const addPhotoLabel = split && photoCount > 0 ? 'Add another photo' : 'Add photo';
  const addPhotoButton = (fill: boolean) => (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className={fill ? 'curate-action curate-compact-target w-full min-w-0' : 'curate-action h-11 w-[88px] gap-1.5 text-tea-text-sec hover:text-tea-text'}
              aria-label={addPhotoLabel}
              title={addPhotoLabel}
              data-curate-action
              {...(fill ? { 'data-testid': 'curate-photo-slot' } : {})}
            >
              {fill ? (
                <span className="curate-compact-chrome w-full border border-tea-border bg-tea-surface text-tea-text-sec hover:text-tea-text" data-curate-compact-chrome>
                  <Camera size={btnIcon} strokeWidth={1.5} />
                  <span>Photo</span>
                </span>
              ) : (
                <>
                  <Camera size={btnIcon} strokeWidth={1.5} />
                  <span>Photo</span>
                </>
              )}
            </button>
  );

  // A permanent two-cell landmark: it never changes size, so adding a
  // photo does not make the context row jump or relocate its actions.
  const photoSlot = (
        <div className="flex h-11 w-[88px] shrink-0 overflow-hidden rounded-md border border-tea-border bg-tea-surface" data-testid="curate-photo-slot">
          {validPhotos[0] ? (
            <button
              type="button"
              onClick={(event) => {
                lightboxTriggerRef.current = event.currentTarget;
                if (onPhotoReplaced) setEditingPhotoUrl(validPhotos[0]); else setMenuPhotoIndex(0);
              }}
              className="relative h-11 w-11 overflow-hidden border-r border-tea-border focus:outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/60"
              aria-haspopup={onPhotoReplaced ? 'dialog' : 'menu'}
              aria-expanded={onPhotoReplaced ? !!editingPhotoUrl : menuPhotoIndex === 0}
              aria-label={onPhotoReplaced ? 'Frame photo 1' : 'Photo actions'}
              title={onPhotoReplaced ? 'Adjust photo framing' : 'Photo actions'}
            >
              <CapturePhotoImage src={validPhotos[0]} alt="Photo 1" className="pointer-events-none h-full w-full object-cover" />
              {validPhotos.length > 1 && (
                <span className="absolute bottom-0.5 right-0.5 rounded-md bg-tea-bg px-1 text-ui-12 tabular-nums text-tea-text">+{validPhotos.length - 1}</span>
              )}
            </button>
          ) : pendingPreviews[0] ? (
            <div className="relative h-11 w-11 border-r border-tea-border">
              <img src={pendingPreviews[0].localUrl} alt="Uploading photo" className={`h-full w-full object-cover ${pendingPreviews[0].failed ? 'opacity-40' : 'opacity-50'}`} />
              {pendingPreviews[0].failed ? (
                <button
                  type="button"
                  onClick={() => setPendingPreviews((prev) => prev.filter((preview) => preview.localUrl !== pendingPreviews[0].localUrl))}
                  className="absolute inset-0 flex items-center justify-center text-tea-error"
                  aria-label="Upload failed, tap to dismiss"
                >
                  <X size={14} />
                </button>
              ) : (
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="h-3.5 w-3.5 animate-spin rounded-full border border-tea-border border-t-transparent" />
                </div>
              )}
            </div>
          ) : addPhotoButton(false)}

          {(validPhotos[0] || pendingPreviews[0]) && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="curate-action h-11 w-11 text-tea-text-sec hover:bg-tea-accent-sub hover:text-tea-text"
              aria-label="Add another photo"
              title="Add another photo"
              data-curate-action
            >
              <ImagePlus size={btnIcon} strokeWidth={1.5} />
            </button>
          )}
        </div>
  );

  // The redesign's Source: the photos sit on the photo spot itself, each
  // framed on a tap with its corner X to delete it, then the camera to add
  // another (before the first photo, the camera alone). No second strip.
  // With places: Label, Dry leaf and Cup first, each its photo or an empty
  // place named in gold, then the rest as Other beside the camera.
  const placeOf = (url: string) => places?.roles?.[url];
  const placeCaption = (url: string) => {
    const place = placeOf(url);
    const word = place ? PHOTO_PLACE_WORDS[place] : 'Other';
    return <button type="button" className="capture-photo-place__word tap-target" aria-label={`${word}: move this photo`} onClick={() => setMovingUrl(url)}>{word}</button>;
  };
  const placedTiles = places ? PHOTO_PLACES.map(place => {
    const url = photoInPlace(places.roles, validPhotos, place);
    if (url) return <React.Fragment key={place}>{renderThumbs(null, null, { photo: photo => photo === url, caption: placeCaption, noPending: true })}</React.Fragment>;
    const word = PHOTO_PLACE_WORDS[place];
    return <button key={place} type="button" className="capture-photo-place capture-photo-place--empty" data-testid={`curate-photo-place-${place}`}
      aria-label={place === 'label' ? 'Scan the label' : `Add the ${word.toLowerCase()} photo`}
      onClick={() => { pendingPlaceRef.current = place; if (place === 'label' && split) setChooseScanSource(true); else fileInputRef.current?.click(); }}>
      <span className="capture-photo-place__frame">{place === 'label' ? <Sparkles size={btnIcon} strokeWidth={1.5} aria-hidden /> : <Camera size={btnIcon} strokeWidth={1.5} aria-hidden />}</span>
      <span className="capture-photo-place__word">{word}</span>
    </button>;
  }) : null;
  const photoButton = iconButton && places ? (
    <span className="capture-photo-tiles capture-photo-places" data-testid="curate-photo-strip">
      {placedTiles}
      {renderThumbs(null, null, { photo: url => !placeOf(url), caption: placeCaption })}
      <span className="capture-photo-place">
        <button type="button" onClick={() => { pendingPlaceRef.current = null; fileInputRef.current?.click(); }} className="btn-icon tap-target capture-photo-add" aria-label={addPhotoLabel} title={addPhotoLabel} data-testid="curate-photo-slot">
          <Camera size={btnIcon} strokeWidth={1.5} />
        </button>
        <span className="capture-photo-place__word" aria-hidden="true">{validPhotos.some(url => !placeOf(url)) ? 'Add' : 'Other'}</span>
      </span>
    </span>
  ) : iconButton ? (
    <span className="capture-photo-tiles" data-testid="curate-photo-strip">
      {renderThumbs(null, null)}
      <button type="button" onClick={() => fileInputRef.current?.click()} className="btn-icon tap-target capture-photo-add" aria-label={addPhotoLabel} title={addPhotoLabel} data-testid="curate-photo-slot">
        <Camera size={btnIcon} strokeWidth={1.5} />
      </button>
    </span>
  ) : addPhotoButton(true);
  const tileFailed = pendingPreviews.filter(photo => photo.failed).length;
  const tileFailedNote = iconButton && tileFailed > 0 ? <button type="button" className="tap-target text-ui-12 text-tea-text-sec" onClick={() => setPendingPreviews(prev => prev.filter(photo => !photo.failed))}>
    {tileFailed === 1 ? 'A photo' : `${tileFailed} photos`} did not save. Dismiss
  </button> : null;

  // ── Inline row ─────────────────────────────────────────────────────────────
  const stripRow = split ? (
    <>
      {scanTarget ? createPortal(<>{scanFeedback}{scanButton}</>, scanTarget) : null}
      {photoButton}
      {tileFailedNote}
      {stripTarget && (validPhotos.length > 0 || pendingPreviews.length > 0)
        ? createPortal(<div className="flex flex-wrap items-center gap-2" data-testid="curate-photo-strip">
          {renderThumbs(null, null)}
          {pendingPreviews.some(photo => photo.uploading || photo.failed) && <span role="status" className="text-ui-12 text-tea-text-sec">
            {pendingPreviews.some(photo => photo.uploading) ? 'Saving photo…' : 'Photo upload failed'}
          </span>}
        </div>, stripTarget)
        : null}
    </>
  ) : (
    <>
      <div className={`flex w-full min-w-0 items-center ${stripGap}`}>
        <div className={`flex min-w-0 flex-1 flex-row justify-end ${btnGap}`}>
          {scanButton}
        </div>
        {photoSlot}
      </div>
      {validPhotos.length > 0 && <div className="flex flex-wrap gap-2">{renderThumbs(null, null)}</div>}
      {scanFeedback}
    </>
  );

  if (pickerRef) pickerRef.current = () => fileInputRef.current?.click();
  const saving = pendingPreviews.filter(photo => photo.uploading).length;
  const failed = pendingPreviews.filter(photo => photo.failed).length;
  const pickerStatus = saving || failed ? <span role="status" className="text-ui-12 text-tea-text-sec">
    {saving ? `Saving ${saving === 1 ? 'photo' : `${saving} photos`}…` : <>{failed === 1 ? 'A photo' : `${failed} photos`} did not save. <button type="button" className="tap-target text-tea-gold" onClick={() => setPendingPreviews(prev => prev.filter(photo => !photo.failed))}>Dismiss</button></>}
  </span> : null;

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleFileChange}
        className="hidden"
      />

      {split && <>
        <input ref={scanFileInputRef} type="file" accept="image/*" className="hidden"
          onChange={event => { void handleFileChange(event, true); }} />
        <BottomSheet open={chooseScanSource} onOpenChange={setChooseScanSource} title="Scan label">
          <SheetOption label="Choose label photo" leading={<ImagePlus size={16} />}
            onSelect={() => { setChooseScanSource(false); scanFileInputRef.current?.click(); }} />
          <SheetOption label="Use camera" leading={<Camera size={16} />}
            onSelect={() => { setChooseScanSource(false); openScanner(); }} />
        </BottomSheet>
        {places && <BottomSheet open={!!movingUrl} onOpenChange={open => { if (!open) setMovingUrl(null); }} title="This photo is the">
          {[...PHOTO_PLACES, null].map(place => <SheetOption key={place ?? 'other'} label={place ? PHOTO_PLACE_WORDS[place] : 'Other'}
            selected={!!movingUrl && (placeOf(movingUrl) ?? null) === place}
            onSelect={() => { if (movingUrl) places.onPlace(movingUrl, place); setMovingUrl(null); }} />)}
        </BottomSheet>}
      </>}

      {variant === 'picker' ? pickerStatus : viewerOnly ? null : variant === 'hero' ? heroArea : stripRow}

      {/* Action menu: a bottom sheet so it never clips at the viewport edge
          and gives big thumb-friendly rows. Renders once outside the
          thumbnail loop so we can address any photo by index. */}
      <BottomSheet
          open={menuPhotoIndex !== null}
          onOpenChange={(open) => { if (!open) setMenuPhotoIndex(null); }}
          title="Photo"
          description="Choose what to do with this photo"
        >
          <div className="flex flex-col gap-0.5 px-1">
            <SheetOption
              label="View full size"
              leading={<Maximize2 size={18} strokeWidth={1.75} className="text-tea-text-sec" />}
              onSelect={() => {
                if (menuPhotoIndex !== null) setLightboxIndex(menuPhotoIndex);
                setMenuPhotoIndex(null);
              }}
            />
            <SheetOption
              label="Edit photo"
              hint="Crop, rotate, reposition"
              leading={<Edit3 size={18} strokeWidth={1.75} className="text-tea-text-sec" />}
              onSelect={() => {
                if (menuPhotoIndex !== null) {
                  const targetUrl = validPhotos[menuPhotoIndex];
                  if (targetUrl) setEditingPhotoUrl(targetUrl);
                }
                setMenuPhotoIndex(null);
              }}
            />
            {onRemovePhoto && (
              <SheetOption
                label="Delete"
                hint="Remove this photo from the entry"
                leading={<Trash2 size={18} strokeWidth={1.75} className="text-tea-error" />}
                onSelect={() => {
                  if (menuPhotoIndex !== null) {
                    const targetUrl = validPhotos[menuPhotoIndex];
                    if (targetUrl && photos) {
                      onRemovePhoto(photos.indexOf(targetUrl));
                    }
                  }
                  setMenuPhotoIndex(null);
                }}
              />
            )}
          </div>
        </BottomSheet>

      {scannerModal}
      {lightbox}

      {/* In-app photo editor, wraps react-easy-crop via SquareCropModal.
          Output goes back through the private upload and replaces the original
          via onPhotoReplaced so callers don't need to know the new URL. */}
      <SquareCropModal
        isOpen={!!editingPhotoUrl}
        source={frameReady ? editingPhotoSource ?? null : null}
        initialFrame={editingFrame.data?.frame}
        allowAspectSelection
        loadError={editingFrame.error?.message}
        title="Frame photo"
        confirmLabel={savingEdit ? 'Saving…' : 'Save framing'}
        outputSize={1600}
        outputQuality={0.88}
        onClose={closeFrame}
        onViewOriginal={() => {
          setViewOriginal(true);
          setLightboxIndex(validPhotos.indexOf(editingPhotoUrl!));
          setEditingPhotoUrl(null);
        }}
        onConfirm={async (preview, frame) => {
          if (!editingPhotoUrl || !editingPhotoSource) return;
          const { activeAccountId: accountId, activeUserId: userId } = useAppStore.getState();
          if (!accountId || !userId) throw new Error('Sign in to save photo framing.');
          const expectedAuth = { accountId, userId };
          setSavingEdit(true);
          try {
            let originalUrl = editingPhotoUrl;
            let identity = capturePhotoIdentity(originalUrl);
            // Legacy external photos get a private copy of their original bytes.
            if (!identity) {
              const response = await fetch(editingPhotoSource);
              if (!response.ok) throw new Error('The original photo could not be loaded.');
              originalUrl = await uploadPhoto(await response.blob());
              identity = capturePhotoIdentity(originalUrl);
              if (!identity) throw new Error('The original photo could not be kept.');
            }
            await capturePhotoApi.saveFrame(identity.entryId, identity.photoId, preview, frame, expectedAuth);
            if (originalUrl !== editingPhotoUrl) onPhotoReplaced?.(editingPhotoUrl, originalUrl);
            queryClient.setQueryData(['capture-photo-frame', accountId, userId, originalUrl], { frame });
            await queryClient.invalidateQueries({ queryKey: ['capture-photo-bytes', accountId, userId, originalUrl, false, false], exact: true });
            setEditingPhotoUrl(null);
            if (viewerOnly) onViewerClose?.();
          } finally {
            setSavingEdit(false);
          }
        }}
      />
    </>
  );
};

export default PhotoCapture;
