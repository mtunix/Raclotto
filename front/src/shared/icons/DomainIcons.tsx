import Icon from "@ant-design/icons";
import type { GetProps } from "antd";

/**
 * Raclotto's own concepts that antd's icon set has no picture for, drawn to sit beside it:
 * 24px grid, 2px outline in the current colour, sized by font-size like any antd icon.
 */
type IconProps = Partial<GetProps<typeof Icon>>;

function outline(paths: React.ReactNode) {
  return function Svg() {
    return (
      <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        {paths}
      </svg>
    );
  };
}

const DieSvg = outline(
  <>
    <path d="M12 3 20 7.5 12 12 4 7.5Z" />
    <path d="M4 7.5v9l8 4.5 8-4.5v-9M12 12v9" />
    <circle cx="12" cy="7.5" r="0.6" fill="currentColor" />
    <circle cx="8" cy="14" r="0.6" fill="currentColor" />
    <circle cx="16" cy="12.5" r="0.6" fill="currentColor" />
    <circle cx="16" cy="16.5" r="0.6" fill="currentColor" />
  </>,
);
const SauceSvg = outline(<path d="M12 3c-3 4-6.5 7.8-6.5 11.5a6.5 6.5 0 0 0 13 0C18.5 10.8 15 7 12 3Z" />);
const PanSvg = outline(
  <>
    <path d="M2.5 9.5h14l-1.4 6.2a2 2 0 0 1-2 1.6H5.9a2 2 0 0 1-2-1.6Z" />
    <path d="m16.5 11 5-2" />
  </>,
);
const ChiliSvg = outline(
  <>
    <path d="M15 7c3.5 0 5 3.5 2.5 7.5S9 20.5 4 20c3.5-2.5 5.6-6.4 6.6-10.3C11.1 8 12.8 7 15 7Z" />
    <path d="M15 7c0-1.8.8-3.2 2.5-4" />
  </>,
);
const CandySvg = outline(
  <>
    <circle cx="12" cy="12" r="4" />
    <path d="M8.2 10.7 3.5 8v8l4.7-2.7M15.8 10.7 20.5 8v8l-4.7-2.7" />
  </>,
);
const WildcardSvg = outline(
  <>
    <rect x="5.5" y="3" width="13" height="18" rx="2" />
    <path d="m12 8 1.2 2.8L16 12l-2.8 1.2L12 16l-1.2-2.8L8 12l2.8-1.2Z" />
  </>,
);

const BingoSvg = outline(
  <>
    <rect x="3.5" y="3.5" width="17" height="17" rx="2" />
    <path d="M9.2 3.5v17M14.8 3.5v17M3.5 9.2h17M3.5 14.8h17" strokeWidth={1.4} />
    <path d="m5 5 14 14" strokeWidth={3} />
  </>,
);

/** A fill: what gets diced into the pan. */
export const IngredientIcon = (props: IconProps) => <Icon component={DieSvg} aria-hidden {...props} />;
export const SauceIcon = (props: IconProps) => <Icon component={SauceSvg} aria-hidden {...props} />;
/** A raclette pan, for its preparation. */
export const PanIcon = (props: IconProps) => <Icon component={PanSvg} aria-hidden {...props} />;
export const ChiliIcon = (props: IconProps) => <Icon component={ChiliSvg} aria-hidden {...props} />;
export const CandyIcon = (props: IconProps) => <Icon component={CandySvg} aria-hidden {...props} />;
/** A bingo card with a full line. */
export const BingoIcon = (props: IconProps) => <Icon component={BingoSvg} aria-hidden {...props} />;
export const WildcardIcon = (props: IconProps) => <Icon component={WildcardSvg} aria-hidden {...props} />;
