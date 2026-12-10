import { ArrowUpRight } from 'lucide-react';
import { useCatalog } from '../../catalog/CatalogContext';
import { getSupportLinks } from '../../../shared/constants/contact';
import { createMicroTiltHandlers } from '../../../shared/utils/tactile3d';

const channelTilt = createMicroTiltHandlers(2.4);

export default function SupportContactLinks() {
  const { settings } = useCatalog();
  const { zalo, telegram } = getSupportLinks(settings);
  const channels = [
    { label: 'Liên hệ qua Zalo', icon: 'zalo', href: zalo },
    { label: 'Liên hệ qua Telegram', icon: 'telegram', href: telegram },
  ];

  return (
    <section className="sp-v2-channels" aria-label="Kênh hỗ trợ">
      {channels.map(({ label, icon, href }) => (
        <a
          key={icon}
          className="sp-v2-channel tactile-3d is-resting"
          href={href}
          target="_blank"
          rel="noreferrer"
          {...channelTilt}
        >
          <span className="sp-v2-channel__ico sp-v2-channel__ico--img">
            <img src={`/assets/${icon}_icon.svg`} alt="" />
          </span>
          <div className="sp-v2-channel__copy">
            <div className="sp-v2-channel__title"><strong>{label}</strong></div>
          </div>
          <ArrowUpRight size={17} className="sp-v2-channel__arrow" />
        </a>
      ))}
    </section>
  );
}
