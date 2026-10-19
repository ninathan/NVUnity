# ANPR movement log handoff

## Required behavior

Every successful ANPR detection must be stored in `public.plate_logs` and must
have a `movement_type` of `entry` or `exit`.

For each normalized plate number, alternate the movement:

- The first detection is `entry`.
- A detection whose previous log is `entry` is `exit`.
- A detection whose previous log is `exit` is `entry`.

Plate numbers must be normalized in the same way as the application:
trim whitespace, convert to uppercase, and remove spaces and hyphens. Direction
tracking is independent for every plate.

## Database integration

Apply migration
`supabase/migrations/20261019_vehicle_movement_logs.sql`, then call the
`public.record_vehicle_detection` RPC for every detection. The RPC performs the
lookup and insert atomically and uses a per-plate advisory transaction lock,
so do not calculate the direction in the ANPR application.

RPC parameters:

```text
p_plate_number  text        required
p_plate_type    text        optional
p_confidence    numeric     optional
p_detected_at   timestamptz optional; defaults to now()
p_camera_name   text        optional
p_image_url     text        optional
p_status        text        optional
```

Example Supabase call:

```ts
await supabase.rpc("record_vehicle_detection", {
  p_plate_number: detectedPlate,
  p_plate_type: plateType ?? null,
  p_confidence: confidence ?? null,
  p_detected_at: detectedAt ?? new Date().toISOString(),
  p_camera_name: cameraName ?? null,
  p_image_url: imageUrl ?? null,
  p_status: "detected",
});
```

The ANPR service must use a server-side/service-role client because execution
of this RPC is intentionally restricted to `service_role`. Handle and log RPC
errors explicitly; do not fall back to a direct insert because that would
bypass the direction logic.

## Verification checklist

1. Apply the migration in the target Supabase project.
2. Send two detections for the same plate and verify the returned rows are
   `entry`, then `exit`.
3. Send a third detection and verify it is `entry`.
4. Send detections for a second plate and verify its sequence starts at
   `entry`.
5. Send concurrent detections for one plate and verify the stored sequence
   alternates in `detected_at`/`id` order without duplicate adjacent
   directions.
6. Confirm the Vehicle Monitoring page displays and searches the movement
   value.
