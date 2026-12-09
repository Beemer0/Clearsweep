import { DRAW_ORDER, diagramLayout } from "@/lib/diagram";
import type { BodyType } from "@/schemas/enums";

interface Props {
  readonly bodyType: BodyType;
  readonly highVoltage?: boolean;
  readonly className?: string;
}

/** Small static top-down silhouette for cards (decorative; the card text carries the meaning). */
export function BodySilhouette({ bodyType, highVoltage = false, className }: Props) {
  const layout = diagramLayout(bodyType, highVoltage);
  return (
    <svg viewBox={`0 0 ${layout.width} ${layout.height}`} className={className} aria-hidden="true" focusable="false">
      <rect {...rectProps(layout.outline)} className="fill-raised stroke-line" strokeWidth={6} />
      {DRAW_ORDER.flatMap((zone) =>
        layout.zones[zone].map((rect, index) => (
          <rect key={`${zone}-${index}`} {...rectProps(rect)} className="fill-zone stroke-line" strokeWidth={4} />
        )),
      )}
      {layout.highVoltage && (
        <rect {...rectProps(layout.highVoltage.band)} className="fill-warn" opacity={0.75} />
      )}
    </svg>
  );
}

export function rectProps(rect: { x: number; y: number; w: number; h: number; rx?: number }) {
  return { x: rect.x, y: rect.y, width: rect.w, height: rect.h, rx: rect.rx ?? 6 };
}
