import {supportOpen} from '../../../shared/utils/websiteSettings';
import { ArrowUpRight } from 'lucide-react';
import { useCatalog } from '../../catalog/CatalogContext';
import { getSupportLinks } from '../../../shared/constants/contact';
import { createMicroTiltHandlers } from '../../../shared/utils/tactile3d';

const channelTilt = createMicroTiltHandlers(2.4);

export default function SupportContactLinks() {
  const { settings } = useCatalog();
  const { zalo, telegram,group,phone,email } = getSupportLinks(settings);
  const channels = [
    { label: 'Liên hệ qua Zalo', icon: 'zalo', href: zalo },
    { label: 'Liên hệ qua Telegram', icon: 'telegram', href: telegram },
    {label:'Nhóm Zalo',icon:'zalo',href:group},{label:settings.hotline||'Hotline',href:phone},{label:settings.support_email||'Email',href:email},
  ].filter(channel=>channel.href);

  return (
    <section className="sp-v2-channels" aria-label="Kênh hỗ trợ">
      <p className="hp-config-text">{supportOpen(settings)?'Đang trong giờ hỗ trợ':'Ngoài giờ hỗ trợ'} · {settings.support_open||'08:00'} – {settings.support_close||'23:00'} · Phản hồi dự kiến: {settings.support_response||'3–10 phút'}</p>
      {channels.map(({ label, icon, href }) => (
        <a
          key={label}
          className="sp-v2-channel tactile-3d is-resting"
          href={href}
          target="_blank"
          rel="noreferrer"
          {...channelTilt}
        >
          {icon&&<span className="sp-v2-channel__ico sp-v2-channel__ico--img">
            <img src={`/assets/${icon}_icon.svg`} alt="" />
          </span>}
          <div className="sp-v2-channel__copy">
            <div className="sp-v2-channel__title"><strong>{label}</strong></div>
          </div>
          <ArrowUpRight size={17} className="sp-v2-channel__arrow" />
        </a>
      ))}
    </section>
  );
}
