import { LogoMark } from './icons';

export function Wordmark() {
  return (
    <span className="wordmark">
      <LogoMark className="wordmark__mark" size={26} />
      <span>Finishroll</span>
    </span>
  );
}
