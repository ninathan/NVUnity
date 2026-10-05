"use client";

import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { CameraDevice, Html5Qrcode, Html5QrcodeSupportedFormats } from "html5-qrcode";

function cameraError(error: unknown) {
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  if (/NotAllowedError|PermissionDenied|permission denied/i.test(message)) {
    return "Camera permission was denied. Allow camera access in your browser's site settings and Windows camera privacy settings, then try again.";
  }
  if (/NotFoundError|DevicesNotFound/i.test(message)) {
    return "No camera was found. Connect or enable a webcam, then try again.";
  }
  if (/NotReadableError|TrackStartError|Could not start video/i.test(message)) {
    return "The camera could not start. Close other apps using it and check that the camera is enabled, then try again.";
  }
  return `Unable to start the camera: ${message}`;
}

function defaultCamera(cameras: CameraDevice[]) {
  return cameras.find(({ label }) => /front|user|facetime|selfie/i.test(label)) ?? cameras[0];
}

export default function ReservationQrScanner({
  active,
  onActiveChange,
  onScan,
  disabled,
}: {
  active: boolean;
  onActiveChange: (active: boolean) => void;
  onScan: (code: string) => Promise<void>;
  disabled: boolean;
}) {
  const id = useId();
  const operations = useRef<Promise<void>>(Promise.resolve());
  const selectedCameraIdRef = useRef("");
  const [cameras, setCameras] = useState<CameraDevice[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState("");
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const scanned = useEffectEvent((code: string) => {
    onActiveChange(false);
    void onScan(code);
  });
  const failed = useEffectEvent((reason: unknown) => {
    setError(cameraError(reason));
    onActiveChange(false);
  });

  useEffect(() => {
    if (!active) return;
    let disposed = false;
    let accepted = false;
    let scanner: Html5Qrcode | undefined;

    // Serialize startup and shutdown, including a stop while permission is pending.
    operations.current = operations.current.then(async () => {
      if (disposed) return;
      try {
        if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
          throw new Error("Camera access requires HTTPS or localhost and a browser that supports camera access.");
        }
        const availableCameras = await Html5Qrcode.getCameras();
        if (availableCameras.length === 0) {
          throw new Error("No camera was found. Connect or enable a webcam, then try again.");
        }
        const preferredCamera = availableCameras.find(({ id }) => id === selectedCameraIdRef.current)
          ?? defaultCamera(availableCameras);
        selectedCameraIdRef.current = preferredCamera.id;
        setCameras(availableCameras);
        setSelectedCameraId(preferredCamera.id);
        scanner = new Html5Qrcode(id, {
          formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
          verbose: false,
        });
        await scanner.start(
          preferredCamera.id,
          {
            fps: 10,
            qrbox: (width, height) => {
              const size = Math.floor(Math.min(width, height, 300) * 0.8);
              return { width: size, height: size };
            },
          },
          (code) => {
            if (disposed || accepted) return;
            accepted = true;
            scanned(code);
          },
          () => { /* Frames without a QR code are normal. */ },
        );
        if (!disposed) setReady(true);
      } catch (reason) {
        if (!disposed) failed(reason);
      }
    });

    return () => {
      disposed = true;
      operations.current = operations.current.then(async () => {
        if (!scanner) return;
        try {
          if (scanner.isScanning) await scanner.stop();
          scanner.clear();
        } catch (reason) {
          console.error("Unable to release QR camera:", reason);
        }
      });
    };
  }, [active, id]);

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-white">QR Scanner</h2>
        <button
          type="button"
          disabled={disabled && !active}
          onClick={() => {
            setError("");
            setReady(false);
            onActiveChange(!active);
          }}
          className="rounded-full bg-[#00C4A7] px-4 py-2 text-sm font-bold text-[#0B1F3A] transition hover:bg-[#00b398] disabled:opacity-50"
        >
          {active ? "Stop Scanner" : "Start Scanner"}
        </button>
      </div>
      <label className="block text-sm font-semibold text-slate-200">
        Camera
        <select
          value={selectedCameraId}
          disabled={active || disabled}
          onChange={(event) => {
            selectedCameraIdRef.current = event.target.value;
            setSelectedCameraId(event.target.value);
          }}
          className="mt-2 w-full rounded-xl border border-white/15 bg-slate-950/60 px-3 py-2 text-sm font-normal text-white outline-none focus:border-[#00C4A7] disabled:opacity-60"
        >
          {cameras.length === 0 ? (
            <option value="">Camera options appear when scanning starts</option>
          ) : (
            cameras.map((camera, index) => (
              <option key={camera.id} value={camera.id}>
                {camera.label || `Camera ${index + 1}`}
              </option>
            ))
          )}
        </select>
      </label>
      <div id={id} className="min-h-[320px] overflow-hidden rounded-[1.5rem] border border-white/10 bg-slate-950/40" />
      <p role={error ? "alert" : "status"} className="text-sm text-slate-200">
        {error || (active
          ? ready ? "Point the camera at your reservation QR code." : "Starting camera… Allow camera access if your browser asks."
          : "Select Start Scanner to turn on the camera.")}
      </p>
    </>
  );
}
