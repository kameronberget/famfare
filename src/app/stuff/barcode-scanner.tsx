"use client";

import { useEffect, useRef, useState } from "react";
import { normalizeBarcode } from "@/lib/stuff";

// The browser's built-in detector (Chrome, Android). Not in TypeScript's DOM lib yet.
type DetectedBarcode = { rawValue: string };
type BarcodeDetectorLike = { detect(source: CanvasImageSource | ImageBitmap): Promise<DetectedBarcode[]> };
type BarcodeDetectorCtor = {
  new (options: { formats: string[] }): BarcodeDetectorLike;
  getSupportedFormats(): Promise<string[]>;
};

const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e"];

async function nativeDetector(): Promise<BarcodeDetectorLike | null> {
  const Ctor = (globalThis as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
  if (!Ctor) return null;
  const supported = await Ctor.getSupportedFormats().catch(() => [] as string[]);
  const formats = FORMATS.filter((f) => supported.includes(f));
  return formats.length > 0 ? new Ctor({ formats }) : null;
}

// Live video needs a secure page (HTTPS or localhost) and camera support. Phones
// opening the dev server by IP over plain http don't qualify; they use the
// camera app instead (CameraCapture), which works everywhere.
export function canUseLiveCamera() {
  return typeof window !== "undefined" && window.isSecureContext && Boolean(navigator.mediaDevices?.getUserMedia);
}

// Draw a photo upright and scaled so its longest side is `maxSide`
async function photoCanvas(bitmap: ImageBitmap, maxSide: number) {
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas;
}

// Read a barcode from a still photo. Phone photos are large (12 MP) and often
// decode better scaled down, so a few sizes are tried.
export async function barcodeFromPhoto(file: Blob): Promise<string | null> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return null; // A format the browser can't open (e.g. HEIC on desktop Chrome)
  }
  try {
    const native = await nativeDetector();
    const { BrowserMultiFormatReader } = await import("@zxing/browser");
    const { BarcodeFormat, DecodeHintType } = await import("@zxing/library");
    const hints = new Map<number, unknown>([
      [DecodeHintType.TRY_HARDER, true],
      [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E]],
    ]);
    const reader = new BrowserMultiFormatReader(hints);

    for (const maxSide of [1600, 1000, 2400]) {
      const canvas = await photoCanvas(bitmap, maxSide);
      if (native) {
        for (const code of await native.detect(canvas).catch(() => [])) {
          const upc = normalizeBarcode(code.rawValue);
          if (upc) return upc;
        }
      }
      try {
        const upc = normalizeBarcode(reader.decodeFromCanvas(canvas).getText());
        if (upc) return upc;
      } catch {
        // Not found at this size; try the next
      }
    }
    return null;
  } finally {
    bitmap.close();
  }
}

// Opens the phone's camera app (rear camera) and reads the barcode from the
// photo. Works on plain http, where live video isn't allowed.
export function CameraCapture({
  onResult,
  children,
  className,
}: {
  onResult: (upc: string | null, photo: File) => void;
  children: React.ReactNode;
  className?: string;
}) {
  const [reading, setReading] = useState(false);
  return (
    <label className={`${className ?? ""} ${reading ? "pointer-events-none opacity-70" : "cursor-pointer"}`}>
      {reading ? "Reading the barcode…" : children}
      <input
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = ""; // Allow retaking the same photo
          if (!file) return;
          setReading(true);
          const upc = await barcodeFromPhoto(file);
          setReading(false);
          onResult(upc, file);
        }}
      />
    </label>
  );
}

// Live camera scanning. Stops itself once it reads a valid barcode.
export function BarcodeScanner({ onDetected, onClose }: { onDetected: (upc: string) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let stopped = false;
    let stop: () => void = () => {};
    const done = (upc: string) => {
      if (stopped) return;
      stopped = true;
      stop();
      onDetected(upc);
    };

    (async () => {
      const video = videoRef.current;
      if (!video) return;
      try {
        const native = await nativeDetector();
        if (native) {
          const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
          video.srcObject = stream;
          await video.play();
          let frame = 0;
          const tick = async () => {
            if (stopped) return;
            const found = await native.detect(video).catch(() => []);
            for (const code of found) {
              const upc = normalizeBarcode(code.rawValue);
              if (upc) return done(upc);
            }
            frame = requestAnimationFrame(tick);
          };
          stop = () => {
            cancelAnimationFrame(frame);
            stream.getTracks().forEach((t) => t.stop());
          };
          tick();
        } else {
          const { BrowserMultiFormatReader } = await import("@zxing/browser");
          const controls = await new BrowserMultiFormatReader().decodeFromVideoDevice(undefined, video, (result) => {
            const upc = result ? normalizeBarcode(result.getText()) : null;
            if (upc) done(upc);
          });
          stop = () => controls.stop();
          if (stopped) stop();
        }
      } catch {
        setError("We couldn't open the camera. Allow camera access, or type the numbers under the barcode.");
      }
    })();

    return () => {
      stopped = true;
      stop();
    };
  }, [onDetected]);

  return (
    <div className="flex flex-col gap-3">
      <div className="relative overflow-hidden rounded-[1.75rem] bg-ink">
        <video ref={videoRef} className="aspect-[4/3] w-full object-cover" muted playsInline />
        {/* Aiming guide */}
        <div className="pointer-events-none absolute inset-x-[12%] top-1/2 h-24 -translate-y-1/2 rounded-2xl border-4 border-sun/90" />
      </div>
      {error ? (
        <p role="alert" className="rounded-2xl bg-blush px-4 py-3 text-sm font-medium">
          {error}
        </p>
      ) : (
        <p className="text-center text-sm text-muted">Hold the barcode inside the yellow box.</p>
      )}
      <button type="button" onClick={onClose} className="text-sm font-bold">
        Cancel
      </button>
    </div>
  );
}
