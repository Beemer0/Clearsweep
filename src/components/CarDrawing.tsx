import { BODY_SPECS, CENTER_X, WALL, WHEEL, bodyPath, rearWheelY, seatRows, type BodySpec } from "@/lib/vehicle-bodies";
import { BODY_TYPES, type BaselineId, type BodyType } from "@/schemas/enums";

/**
 * A vehicle from above, nose at the top and driver at left: a typical shape for its body type, not a
 * particular model. Colors come from classes in drawing.css.
 */

/** Room around the body for its mirrors, tires and shadow, on the home page. */
const MARGIN = 26;
const RIB_COUNT = 7;
const CARGO_LINE_YS = [470, 580, 690, 800] as const;

const steps = (count: number) => Array.from({ length: count }, (_, index) => index);

interface Edges {
  readonly left: number;
  readonly right: number;
  /** Half the cabin's width. */
  readonly inner: number;
}

const edgesOf = ({ halfWidth }: BodySpec): Edges => ({ left: CENTER_X - halfWidth, right: CENTER_X + halfWidth, inner: halfWidth - WALL });

function Wheels({ bodyType, left, right }: Edges & { readonly bodyType: BodyType }) {
  return [WHEEL.frontY, rearWheelY(bodyType)].flatMap((y) =>
    [left - 13, right - 17].map((x) => <rect key={`${x}-${y}`} x={x} y={y} width={WHEEL.width} height={WHEEL.length} rx={WHEEL.radius} className="car-tyre" />),
  );
}

/** Shading, hood creases and lights, kept inside the body's outline. */
function BodyDetails({ spec: { length, halfWidth, hood }, left, right }: Edges & { readonly spec: BodySpec }) {
  const crease = (side: 1 | -1) => {
    const x = (share: number) => CENTER_X + side * halfWidth * share;
    return `M${x(0.6)} ${hood - 6}C${x(0.62)} 110 ${x(0.42)} 60 ${x(0.3)} 36`;
  };
  return (
    <>
      <path d={`M${CENTER_X + halfWidth * 0.52} 0H${right + 20}V${length}H${CENTER_X + halfWidth * 0.52}Z`} className="car-shade" opacity={0.6} />
      <path d={crease(-1) + crease(1)} className="car-crease" />
      <path
        d={`M${left} 78Q${left + 10} 42 ${left + 54} 25L${left + 62} 38Q${left + 30} 50 ${left + 13} 84ZM${right} 78Q${right - 10} 42 ${right - 54} 25L${right - 62} 38Q${right - 30} 50 ${right - 13} 84Z`}
        className="car-headlight"
      />
      <path d={`M${left} ${length - 64}h20v44l22 14v8H${left}ZM${right} ${length - 64}h-20v44l-22 14v8H${right}Z`} className="car-taillight" />
    </>
  );
}

function Seat({ x, y, w, length }: { readonly x: number; readonly y: number; readonly w: number; readonly length: number }) {
  return (
    <>
      <rect x={x} y={y} width={w} height={length} rx={15} className="car-seat" />
      <rect x={x + 7} y={y + 7} width={w - 14} height={length * 0.55} rx={10} className="car-seat-high" />
      <rect x={x + 2} y={y + length - 25} width={w - 4} height={25} rx={11} className="car-seat-back" />
      <rect x={x + w / 2 - 17} y={y + length - 11} width={34} height={16} rx={8} className="car-seat-high" />
    </>
  );
}

/** Windshield, floor, dash, console, seats and steering wheel, seen through the roof. */
function Cabin({ bodyType, spec, left, right, inner }: Edges & { readonly bodyType: BodyType; readonly spec: BodySpec }) {
  const { hood, windshield, roof, seats } = spec;
  const [wallLeft, wallRight] = [CENTER_X - inner, CENTER_X + inner];
  return (
    <>
      <path
        d={`M${left + 17} ${hood + 26}Q${CENTER_X} ${hood - 24} ${right - 17} ${hood + 26}L${wallRight - 4} ${windshield + 20}Q${CENTER_X} ${windshield - 12} ${wallLeft + 4} ${windshield + 20}Z`}
        className="car-glass"
      />
      <path
        d={`M${wallLeft} ${windshield + 22}Q${CENTER_X} ${windshield - 10} ${wallRight} ${windshield + 22}L${wallRight} ${roof - 14}Q${CENTER_X} ${roof + 8} ${wallLeft} ${roof - 14}Z`}
        className="car-floor"
      />
      <path
        d={`M${wallLeft} ${windshield + 22}Q${CENTER_X} ${windshield - 10} ${wallRight} ${windshield + 22}v34Q${CENTER_X} ${windshield + 32} ${wallLeft} ${windshield + 56}Z`}
        className="car-trim"
      />
      <rect x={CENTER_X - 17} y={seats[0] - 8} width={34} height={112} rx={10} className="car-trim" />
      {seatRows(bodyType).map(({ y, length, seats: row, isBench }) => (
        <g key={y}>
          {row.map(({ x, w }) => <Seat key={x} x={x} y={y} w={w} length={length} />)}
          {isBench && <path d={`M${CENTER_X - inner / 3} ${y + 8}v44M${CENTER_X + inner / 3} ${y + 8}v44`} className="car-seat-line" />}
        </g>
      ))}
      <ellipse cx={wallLeft + 56} cy={windshield + 54} rx={33} ry={13} className="car-wheel" />
    </>
  );
}

/** What is behind the seats: a pickup's bed, a sedan's rear glass, a van's bulkhead and floor. */
function Rear({ bodyType, spec, left, right, inner }: Edges & { readonly bodyType: BodyType; readonly spec: BodySpec }) {
  const { bed, roof, rearGlass, halfWidth, cargo } = spec;
  if (bed !== undefined) {
    const ribGap = (halfWidth * 2 - 84) / (RIB_COUNT - 1);
    return (
      <>
        <rect x={left + 18} y={bed[0]} width={halfWidth * 2 - 36} height={bed[1] - bed[0]} rx={10} className="car-floor" />
        <path d={steps(RIB_COUNT).map((rib) => `M${left + 42 + rib * ribGap} ${bed[0] + 14}V${bed[1] - 14}`).join("")} className="car-rib" />
      </>
    );
  }
  if (bodyType === "sedan") {
    return (
      <path
        d={`M${CENTER_X - inner + 4} ${roof - 4}Q${CENTER_X} ${roof + 18} ${CENTER_X + inner - 4} ${roof - 4}L${right - 22} ${rearGlass - 20}Q${CENTER_X} ${rearGlass + 12} ${left + 22} ${rearGlass - 20}Z`}
        className="car-glass"
      />
    );
  }
  if (bodyType !== "cargo_van") return null;
  const lines = [cargo[0] - 22, ...CARGO_LINE_YS].map((y) => `M${CENTER_X - inner + 4} ${y}h${inner * 2 - 8}`);
  return <path d={lines.join("")} className="car-rib" />;
}

const boltPath = ({ length }: BodySpec) => `M${CENTER_X + 13} ${length * 0.47}l-34 58h26l-10 46 40-62h-27l9-42Z`;

/** The vehicle itself, for use inside an <svg>. One of each body type per page: it brings its clip path's id. */
export function CarDrawing({ bodyType }: { readonly bodyType: BodyType }) {
  const spec = BODY_SPECS[bodyType];
  const edges = edgesOf(spec);
  const outline = bodyPath(spec);
  const clipId = `car-outline-${bodyType}`;
  return (
    <>
      <clipPath id={clipId}>
        <path d={outline} />
      </clipPath>
      <path d={outline} transform="translate(12 16)" className="car-shadow" />
      <Wheels bodyType={bodyType} {...edges} />
      <path
        d={`M${edges.left + 4} ${spec.hood + 34}l-27 7q-8 14 3 23l26 2ZM${edges.right - 4} ${spec.hood + 34}l27 7q8 14-3 23l-26 2Z`}
        className="car-shade"
      />
      <path d={outline} className="car-paint" />
      <g clipPath={`url(#${clipId})`}>
        <BodyDetails spec={spec} {...edges} />
      </g>
      <Cabin bodyType={bodyType} spec={spec} {...edges} />
      <Rear bodyType={bodyType} spec={spec} {...edges} />
    </>
  );
}

const symbolId = (bodyType: BodyType) => `car-${bodyType}`;

function symbolBox(bodyType: BodyType) {
  const { halfWidth, length } = BODY_SPECS[bodyType];
  return { width: 2 * (halfWidth + MARGIN), height: length + MARGIN };
}

/** Every body type once, for the <CarIcon>s on the page to repeat. */
export function CarSymbols() {
  return (
    // Not display: none, which would take the clip paths away from the copies.
    <svg width="0" height="0" className="absolute" aria-hidden="true">
      {BODY_TYPES.map((bodyType) => {
        const { width, height } = symbolBox(bodyType);
        return (
          <symbol key={bodyType} id={symbolId(bodyType)} viewBox={`${CENTER_X - width / 2} 0 ${width} ${height}`}>
            <CarDrawing bodyType={bodyType} />
          </symbol>
        );
      })}
    </svg>
  );
}

/** One vehicle from <CarSymbols>, which the page must hold. `ev_hybrid` is a sedan, as on its guide page, with a bolt. */
export function CarIcon({ type, className }: { readonly type: BaselineId; readonly className: string }) {
  const bodyType = type === "ev_hybrid" ? "sedan" : type;
  const { width, height } = symbolBox(bodyType);
  return (
    <svg viewBox={`${CENTER_X - width / 2} 0 ${width} ${height}`} aria-hidden="true" className={`paint-${type} ${className}`}>
      <use href={`#${symbolId(bodyType)}`} x={CENTER_X - width / 2} width={width} height={height} />
      {type === "ev_hybrid" && <path d={boltPath(BODY_SPECS[bodyType])} className="car-bolt" />}
    </svg>
  );
}
