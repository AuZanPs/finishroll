/**
 * The one door to the icon set: Hugeicons Free (core-free-icons +
 * @hugeicons/react). Screens import icons from here, never from the package,
 * so a swap or a rename happens in this file only.
 */
import { forwardRef, type ComponentType, type SVGProps } from 'react';
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react';
import {
  Add01Icon,
  Alert02Icon,
  Archive02Icon,
  ArrowLeft01Icon,
  ArrowReloadHorizontalIcon,
  ArrowRight01Icon,
  ArrowUpRight01Icon,
  Calendar03Icon,
  Camera01Icon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  CloudUploadIcon,
  Copy01Icon,
  Delete02Icon,
  Download04Icon,
  FaceIdIcon,
  Image01Icon,
  InformationCircleIcon,
  Invoice01Icon,
  Link01Icon,
  Location01Icon,
  LockIcon as HugeLockIcon,
  Logout01Icon,
  Menu01Icon,
  Moon02Icon,
  PencilEdit01Icon,
  QrCodeIcon as HugeQrCodeIcon,
  Search01Icon,
  Settings02Icon,
  Shield01Icon,
  Sun03Icon,
  Tick02Icon,
  Ticket01Icon,
  UserGroupIcon,
  ViewIcon,
  ViewOffIcon,
  Wallet01Icon,
  Analytics01Icon,
  Flag01Icon,
  Mail01Icon,
  WifiDisconnected01Icon,
  SmartPhone01Icon,
  Home01Icon,
} from '@hugeicons/core-free-icons';

export type IconProps = Omit<SVGProps<SVGSVGElement>, 'color' | 'ref'> & {
  size?: number | string;
  strokeWidth?: number;
  color?: string;
};

export type Icon = ComponentType<IconProps>;

function wrap(data: IconSvgElement, name: string): Icon {
  const Wrapped = forwardRef<SVGSVGElement, IconProps>(function FinishrollIcon(
    { size = 20, strokeWidth = 1.75, color = 'currentColor', ...rest },
    ref,
  ) {
    return (
      <HugeiconsIcon
        ref={ref}
        icon={data}
        size={size}
        color={color}
        strokeWidth={strokeWidth}
        aria-hidden="true"
        focusable="false"
        {...rest}
      />
    );
  });
  Wrapped.displayName = name;
  return Wrapped;
}

export const AddIcon = wrap(Add01Icon, 'AddIcon');
export const AlertIcon = wrap(Alert02Icon, 'AlertIcon');
export const ArchiveIcon = wrap(Archive02Icon, 'ArchiveIcon');
export const ChevronLeftIcon = wrap(ArrowLeft01Icon, 'ChevronLeftIcon');
export const ChevronRightIcon = wrap(ArrowRight01Icon, 'ChevronRightIcon');
export const ArrowUpRightIcon = wrap(ArrowUpRight01Icon, 'ArrowUpRightIcon');
export const RefreshIcon = wrap(ArrowReloadHorizontalIcon, 'RefreshIcon');
export const CalendarIcon = wrap(Calendar03Icon, 'CalendarIcon');
export const CameraIcon = wrap(Camera01Icon, 'CameraIcon');
export const CloseIcon = wrap(Cancel01Icon, 'CloseIcon');
export const CheckCircleIcon = wrap(CheckmarkCircle02Icon, 'CheckCircleIcon');
export const UploadIcon = wrap(CloudUploadIcon, 'UploadIcon');
export const CopyIcon = wrap(Copy01Icon, 'CopyIcon');
export const DeleteIcon = wrap(Delete02Icon, 'DeleteIcon');
export const DownloadIcon = wrap(Download04Icon, 'DownloadIcon');
export const FaceIcon = wrap(FaceIdIcon, 'FaceIcon');
export const ImageIcon = wrap(Image01Icon, 'ImageIcon');
export const InfoIcon = wrap(InformationCircleIcon, 'InfoIcon');
export const ReceiptIcon = wrap(Invoice01Icon, 'ReceiptIcon');
export const LinkIcon = wrap(Link01Icon, 'LinkIcon');
export const LocationIcon = wrap(Location01Icon, 'LocationIcon');
export const LockIcon = wrap(HugeLockIcon, 'LockIcon');
export const LogoutIcon = wrap(Logout01Icon, 'LogoutIcon');
export const MenuIcon = wrap(Menu01Icon, 'MenuIcon');
export const MoonIcon = wrap(Moon02Icon, 'MoonIcon');
export const EditIcon = wrap(PencilEdit01Icon, 'EditIcon');
export const QrCodeIcon = wrap(HugeQrCodeIcon, 'QrCodeIcon');
export const SearchIcon = wrap(Search01Icon, 'SearchIcon');
export const SettingsIcon = wrap(Settings02Icon, 'SettingsIcon');
export const ShieldIcon = wrap(Shield01Icon, 'ShieldIcon');
export const SunIcon = wrap(Sun03Icon, 'SunIcon');
export const CheckIcon = wrap(Tick02Icon, 'CheckIcon');
export const TicketIcon = wrap(Ticket01Icon, 'TicketIcon');
export const TeamIcon = wrap(UserGroupIcon, 'TeamIcon');
export const ViewIcon2 = wrap(ViewIcon, 'ViewIcon');
export const HideIcon = wrap(ViewOffIcon, 'HideIcon');
export const WalletIcon = wrap(Wallet01Icon, 'WalletIcon');
export const ChartIcon = wrap(Analytics01Icon, 'ChartIcon');
export const FlagIcon = wrap(Flag01Icon, 'FlagIcon');
export const MailIcon = wrap(Mail01Icon, 'MailIcon');
export const OfflineIcon = wrap(WifiDisconnected01Icon, 'OfflineIcon');
export const HomeIcon = wrap(Home01Icon, 'HomeIcon');
export const PhoneIcon = wrap(SmartPhone01Icon, 'PhoneIcon');

/** The mark: a bib tag with two pin holes and a shutter dot. */
export function LogoMark({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <rect x="2.5" y="5" width="19" height="14" rx="2.5" stroke="currentColor" strokeWidth="1.9" />
      <circle cx="6.6" cy="8.9" r="1.05" fill="currentColor" />
      <circle cx="17.4" cy="8.9" r="1.05" fill="currentColor" />
      <circle cx="12" cy="13" r="3" fill="currentColor" />
    </svg>
  );
}
