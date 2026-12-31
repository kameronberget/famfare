"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/art";
import { buttonClass } from "@/components/ui";
import { CameraCapture, canUseLiveCamera } from "./barcode-scanner";

const subscribe = () => () => {};

// "Scan a barcode" on Our Stuff. Opens the camera in one tap: a live
// viewfinder where the page allows it, otherwise the phone's camera app.
export function ScanButton({ size = "md" }: { size?: "md" | "lg" }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  // Known only in the browser; the server renders the camera-app version
  const live = useSyncExternalStore(subscribe, canUseLiveCamera, () => false);
  const className = buttonClass("secondary", size);

  if (live) {
    return (
      <Link href="/stuff/new?start=scan" className={className}>
        <Icon name="camera" className="size-5" />
        Scan a barcode
      </Link>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <CameraCapture
        className={className}
        onResult={(upc) => {
          if (upc) {
            router.push(`/stuff/new?upc=${upc}`);
          } else {
            setError("We couldn't read a barcode in that photo. Try again with the barcode filling the picture, in good light.");
          }
        }}
      >
        <Icon name="camera" className="size-5" />
        Scan a barcode
      </CameraCapture>
      {error && (
        <p role="alert" className="max-w-xs rounded-2xl bg-blush px-4 py-3 text-sm font-medium">
          {error}{" "}
          <Link href="/stuff/new" className="font-bold underline">
            Add it by hand
          </Link>
        </p>
      )}
    </div>
  );
}
