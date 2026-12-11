import { useEffect, useState } from 'react';
import { api } from '../../../services/api/client';
import { AdminCrudModal, Field } from '../shared/Shared';

export function AdminTwoFactor({ notify, refreshSignal=0 }) {
  const [data,setData]=useState(null),[error,setError]=useState(''),[mode,setMode]=useState('');
  const [password,setPassword]=useState(''),[code,setCode]=useState(''),[secret,setSecret]=useState(''),[recovery,setRecovery]=useState([]);
  const load=async()=>{try{setData((await api.get('/admin/security/2fa',{auth:true})).data);setError('');}catch(e){setError(e.message);}};
  useEffect(()=>{void load();},[refreshSignal]);
  const close=()=>{setMode('');setPassword('');setCode('');setSecret('');setError('');};
  const start=next=>{close();setMode(next);};
  const submit=async e=>{
    e.preventDefault();setError('');
    try{
      if(mode==='setup'){
        const response=await api.post('/admin/security/2fa/setup',{password},{auth:true});
        setSecret(response.data.secret);setCode('');setMode('enable');
      }else if(mode==='enable'){
        const response=await api.post('/admin/security/2fa/enable',{password,otpCode:code},{auth:true});
        setRecovery(response.data.recoveryCodes);close();notify(response.message);await load();
      }else{
        const response=await api.post('/admin/security/2fa/disable',{password,otpCode:code},{auth:true});
        close();notify(response.message);await load();
      }
    }catch(e){setError(e.message);}
  };
  return <section className="admin-panel hp-admin-panel">
    <div className="admin-panel__head"><div><h2>Xác thực hai lớp (2FA)</h2><p>Bảo vệ riêng tài khoản quản trị bằng mã từ ứng dụng xác thực.</p></div>{data&&<span className={'status-badge '+(data.enabled?'status-badge--completed':'status-badge--pending')}>{data.enabled?'Đã bật':'Chưa bật'}</span>}</div>
    {error&&!mode&&<p role="alert">{error}</p>}
    {!data?<p className="hp-admin-muted">Chưa tải được trạng thái xác thực.</p>:<>
      <p className="hp-admin-muted">{data.enabled?'Mã khôi phục còn lại: '+data.recoveryRemaining:'Sử dụng ứng dụng Google Authenticator hoặc Microsoft Authenticator.'}</p>
      {!data.available&&<p className="hp-system-note">Máy chủ chưa có khóa mã hóa. Hãy cấu hình INVENTORY_ENCRYPTION_KEY trước khi bật.</p>}
      <button type="button" className={'ao-foot-btn '+(data.enabled?'ao-foot-btn--danger':'ao-foot-btn--primary')} disabled={!data.available} onClick={()=>start(data.enabled?'disable':'setup')}>{data.enabled?'Tắt 2FA':'Thiết lập 2FA'}</button>
    </>}
    {mode&&<AdminCrudModal title={mode==='disable'?'Tắt xác thực hai lớp':'Thiết lập xác thực hai lớp'} description={mode==='enable'?'Thêm khóa vào ứng dụng xác thực, chọn loại mã theo thời gian (TOTP), rồi nhập mã 6 số.':'Xác nhận mật khẩu tài khoản quản trị của bạn.'} submitLabel={mode==='setup'?'Tạo khóa':mode==='enable'?'Bật 2FA':'Tắt 2FA'} onClose={close} onSubmit={submit}>
      {error&&<p role="alert" className="hp-sa-error">{error}</p>}
      {secret&&<div className="hp-system-note"><strong>Khóa thiết lập (giữ bí mật)</strong><p><code>{secret}</code></p><small>Khóa hết hạn sau 10 phút.</small></div>}
      <Field label="Mật khẩu hiện tại"><input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></Field>
      {mode!=='setup'&&<Field label={mode==='enable'?'Mã 6 số từ ứng dụng':'Mã 6 số hoặc mã khôi phục'}><input type="text" autoComplete="one-time-code" maxLength={mode==='enable'?6:24} required value={code} onChange={e=>setCode(e.target.value)}/></Field>}
    </AdminCrudModal>}
    {recovery.length>0&&<AdminCrudModal title="Lưu mã khôi phục" description="Mỗi mã chỉ dùng được một lần. Đây là lần duy nhất mã được hiển thị. Hãy lưu ở nơi riêng tư trước khi đóng." submitLabel="Tôi đã lưu mã" onClose={()=>{if(window.confirm("Bạn đã lưu các mã khôi phục chưa?"))setRecovery([]);}} onSubmit={e=>{e.preventDefault();setRecovery([]);}}><div className="hp-system-note"><ul>{recovery.map(item=><li key={item}><code>{item}</code></li>)}</ul><button type="button" className="ao-foot-btn" onClick={async()=>{try{await navigator.clipboard.writeText(recovery.join('\n'));notify('Đã sao chép mã khôi phục.');}catch{notify('Không sao chép được. Hãy lưu thủ công.','error');}}}>Sao chép mã</button></div></AdminCrudModal>}
  </section>;
}
